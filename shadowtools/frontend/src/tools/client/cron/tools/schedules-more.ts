/* Common schedule generators (part 2): fixed times, month boundaries, nth weekdays, intervals, ranges, seasons and holidays. */
import type { Opts } from "../../shared/opts";
import { now } from "../core/clock";
import { T, mk, FROM } from "../core/a-kit";
import { dowText, emitSchedule, parseDays, parseIntList, parseTimes, targetOpt, timeGroups, unixLine, commandOpt } from "../core/a-sched";
import { countOpt, duration, fromOpt, intervalStats, langOpt, numOpt, readWhen, readZone, stop, strOpt, tzOpt } from "../core/cron-common";
import { compress } from "../core/cron-format";
import { nextRuns, type Run } from "../core/cron-next";
import { parseCron } from "../core/cron-parse";
import type { CronOption, CronTool } from "../core/spec";

const L_SCHED = T(
  "Writes the schedule as Unix five-field cron (Vixie rules) and converts it to other dialects, flagging everything lost. Run times are a simulation in the chosen time zone; nothing is executed and your platform's daylight saving handling may differ.",
  "សរសេរកាលវិភាគជា Unix cron ប្រាំវាល (ច្បាប់ Vixie) ហើយបម្លែងទៅគ្រាមភាសាផ្សេងដោយបង្ហាញអ្វីដែលបាត់បង់។ ម៉ោងដំណើរការគឺជាការក្លែងធ្វើក្នុងតំបន់ម៉ោងដែលបានជ្រើស គ្មានអ្វីដំណើរការទេ ហើយការគ្រប់គ្រងម៉ោងរដូវក្តៅរបស់វេទិកាអ្នកអាចខុសគ្នា។",
);
const L_GUARD = T(
  `${L_SCHED[0]} Plain cron cannot express this rule: the Unix output is a safe run-daily-and-test wrapper that you must review and test, and Quartz, Spring, EventBridge and systemd lines are given where the dialect supports it.`,
  `${L_SCHED[1]} cron ធម្មតាមិនអាចបង្ហាញច្បាប់នេះបានទេ លទ្ធផល Unix គឺជា wrapper ដំណើរការរាល់ថ្ងៃហើយពិនិត្យ ដែលអ្នកត្រូវត្រួតពិនិត្យ និងសាកល្បង ហើយបន្ទាត់ Quartz Spring EventBridge និង systemd ត្រូវបានផ្តល់ពេលគ្រាមភាសាគាំទ្រ។`,
);
const REFS = ["man-crontab-5", "quartz-crontrigger", "iana-tz"];
const B = { from: FROM, count: 3 };
const std = (def: Parameters<typeof targetOpt>[0] = "unix"): CronOption[] => [
  targetOpt(def),
  tzOpt(),
  fromOpt,
  countOpt(5, 100),
  commandOpt,
  langOpt,
];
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
const t1 = (o: Opts, def = "09:00") => parseTimes(o.str("time", def) ?? def)[0];
const dayPart = (o: Opts, def = "*") => dowText(parseDays(o.str("days", def) ?? def));
const GUARD_HEAD = "#!/usr/bin/env bash\nset -eu\n";
const guard = (title: string, cond: string, usage: string): string =>
  `${GUARD_HEAD}# ${title}\n# GNU date (Linux). On macOS/BSD replace "date -d" with "date -v".\n${cond}\nexec "$@"\n\n# crontab (the wrapper keeps % signs out of the crontab line):\n${usage}`;

const ymd = (r: Run) => r.local.slice(0, 10);
const dayNum = (s: string) => Math.floor(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 86_400_000);

function fixedTimeTool(def: {
  kh: string;
  ovEn: string;
  ovKh: string;
  useEn: string;
  useKh: string;
  time: string;
  days?: boolean;
  dom?: string;
  month?: string;
  rel: string[];
  s2: Record<string, string | number | boolean>;
  note?: [string, string];
}): CronTool {
  return mk({
    kh: def.kh,
    ov: T(def.ovEn, def.ovKh),
    use: T(def.useEn, def.useKh),
    lim: L_SCHED,
    opts: [time(def.time), ...(def.days ? [days("*")] : []), ...std()],
    s: [B, { ...B, ...def.s2 }],
    rel: def.rel,
    refs: REFS,
    run: (o) => {
      const t = t1(o, def.time);
      return emitSchedule(o, {
        srcs: [unixLine(String(t.m), String(t.h), def.dom ?? "*", def.month ?? "*", def.days ? dayPart(o) : "*")],
        notes: def.note ? [T(def.note[0], def.note[1])] : [],
      });
    },
  });
}

export const scheduleMoreTools: Record<string, CronTool> = {
  "biweekly-schedule-generator": mk({
    kh: "កម្មវិធីបង្កើតកាលវិភាគរាល់ពីរសប្តាហ៍",
    ov: T(
      "Builds a schedule that runs every second week. Plain cron cannot do this, so the tool gives a weekly cron line plus a small wrapper that tests the week number, and lists the real run dates.",
      "បង្កើតកាលវិភាគដំណើរការរាល់ពីរសប្តាហ៍។ cron ធម្មតាមិនអាចធ្វើបានទេ ដូច្នេះឧបករណ៍ផ្តល់បន្ទាត់ cron ប្រចាំសប្តាហ៍ និង wrapper តូចដែលពិនិត្យលេខសប្តាហ៍ ហើយរាយកាលបរិច្ឆេទពិត។",
    ),
    use: T(
      "Use it for fortnightly payroll, reports and rotations. Give the date of a week that should run.",
      "ប្រើសម្រាប់ប្រាក់ខែ របាយការណ៍ និងវេនរាល់ពីរសប្តាហ៍។ សូមផ្តល់កាលបរិច្ឆេទនៃសប្តាហ៍ដែលត្រូវដំណើរការ។",
    ),
    lim: L_GUARD,
    opts: [
      days("mon"),
      time("09:00"),
      strOpt(
        "start",
        "2026-01-12",
        "Any date (YYYY-MM-DD) inside a week that should run; every second week after it runs too.",
        "កាលបរិច្ឆេទណាមួយ (YYYY-MM-DD) ក្នុងសប្តាហ៍ដែលត្រូវដំណើរការ ហើយរាល់ពីរសប្តាហ៍បន្ទាប់ក៏ដំណើរការដែរ។",
      ),
      ...std(),
    ],
    s: [
      { ...B, count: 4 },
      { ...B, days: "fri", time: "16:00", start: "2026-01-16", count: 4 },
    ],
    rel: ["weekly-cron-generator", "cron-schedule-calendar", "monthly-cron-generator", "specific-day-of-week-cron-generator"],
    refs: REFS,
    run: (o) => {
      const t = t1(o);
      const dow = dayPart(o, "mon");
      const start = (o.str("start", "2026-01-12") ?? "").trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(start))
        stop(["The start date must look like 2026-01-12.", "កាលបរិច្ឆេទចាប់ផ្តើមត្រូវមានទម្រង់ដូច 2026-01-12។"]);
      const startDay = dayNum(start);
      const weekStart =
        startDay - ((new Date(Date.UTC(+start.slice(0, 4), +start.slice(5, 7) - 1, +start.slice(8, 10))).getUTCDay() + 6) % 7);
      const src = unixLine(String(t.m), String(t.h), "*", "*", dow);
      return emitSchedule(o, {
        srcs: [src],
        notes: [
          T(
            "Weeks are counted Monday to Sunday from the week that contains the start date.",
            "សប្តាហ៍រាប់ពីច័ន្ទដល់អាទិត្យ ចាប់ពីសប្តាហ៍ដែលមានកាលបរិច្ឆេទចាប់ផ្តើម។",
          ),
        ],
        runs: (from, count, zone) => {
          const c = parseCron(src, "unix").cron!;
          const all = nextRuns(c, from, 1000, { zone }).filter(
            (r) => Math.floor((dayNum(ymd(r)) - weekStart) / 7) % 2 === 0 && dayNum(ymd(r)) >= weekStart,
          );
          return all.slice(0, count);
        },
        workaround: undefined,
        extra: [
          {
            title: T(
              "Wrapper script that keeps every second week (review and test before use)",
              "ស្គ្រីប wrapper ដែលរក្សារាល់ពីរសប្តាហ៍ (ត្រួតពិនិត្យ និងសាកល្បងមុនប្រើ)",
            ),
            text: guard(
              "runs the command only in every second week",
              `start="${start}"\nstart_monday=$(( $(date -d "$start" +%s) / 86400 - ($(date -d "$start" +%u) - 1) ))\ntoday=$(( $(date +%s) / 86400 ))\n[ $(( (today - start_monday) / 7 % 2 )) -eq 0 ] || exit 0`,
              `${src} /usr/local/bin/every-other-week.sh /path/to/job`,
            ),
          },
        ],
      });
    },
  }),
  "quarterly-cron-generator": mk({
    kh: "កម្មវិធីបង្កើត cron ប្រចាំត្រីមាស",
    ov: T(
      "Builds a cron schedule that runs once every three months on a chosen day and time, starting from a chosen month.",
      "បង្កើតកាលវិភាគ cron ដែលដំណើរការម្តងរាល់បីខែនៅថ្ងៃ និងម៉ោងដែលបានជ្រើស ចាប់ផ្តើមពីខែដែលបានជ្រើស។",
    ),
    use: T(
      "Use it for quarterly reports, reviews and renewals. The start month shifts the quarters: 1 gives Jan/Apr/Jul/Oct, 2 gives Feb/May/Aug/Nov.",
      "ប្រើសម្រាប់របាយការណ៍ ការត្រួតពិនិត្យ និងការបន្តប្រចាំត្រីមាស។ ខែចាប់ផ្តើមប្តូរត្រីមាស៖ 1 ឱ្យ មករា/មេសា/កក្កដា/តុលា 2 ឱ្យ កុម្ភៈ/ឧសភា/សីហា/វិច្ឆិកា។",
    ),
    lim: L_SCHED,
    opts: [
      numOpt("startMonth", 1, 1, 12, "First month of the quarter pattern (1-12).", "ខែដំបូងនៃលំនាំត្រីមាស (1-12)។"),
      numOpt("day", 1, 1, 28, "Day of the month (1-28 so it exists in every month).", "ថ្ងៃក្នុងខែ (1-28 ដើម្បីឱ្យមានគ្រប់ខែ)។"),
      time("06:00"),
      ...std(),
    ],
    s: [
      { ...B, count: 4 },
      { ...B, startMonth: 2, day: 15, time: "08:00", count: 4 },
    ],
    rel: ["yearly-cron-generator", "monthly-cron-generator", "seasonal-schedule-generator", "cron-yearly-schedule-visualizer"],
    refs: REFS,
    run: (o) => {
      const sm = o.int("startMonth", 1, 1, 12);
      const months = [0, 3, 6, 9].map((k) => ((sm - 1 + k) % 12) + 1).sort((a, b) => a - b);
      const t = t1(o, "06:00");
      return emitSchedule(o, { srcs: [unixLine(String(t.m), String(t.h), String(o.int("day", 1, 1, 28)), compress(months, 1, 12), "*")] });
    },
  }),
  "midnight-cron-generator": mk({
    kh: "កម្មវិធីបង្កើត cron ពាក់កណ្តាលអធ្រាត្រ",
    ov: T(
      "Builds a cron schedule for midnight (00:00) every day, every week, every month or every year, with the matching macro.",
      "បង្កើតកាលវិភាគ cron សម្រាប់ពាក់កណ្តាលអធ្រាត្រ (00:00) រាល់ថ្ងៃ សប្តាហ៍ ខែ ឬឆ្នាំ ជាមួយ macro ដែលត្រូវគ្នា។",
    ),
    use: T(
      "Use it for nightly rollovers. In some time zones midnight does not exist on the day clocks go forward; the run list shows how the dialect handles it.",
      "ប្រើសម្រាប់ការផ្លាស់ប្តូរពេលយប់។ ក្នុងតំបន់ម៉ោងខ្លះ ពាក់កណ្តាលអធ្រាត្រមិនមានក្នុងថ្ងៃដែលនាឡិកាទៅមុខ ហើយបញ្ជីការដំណើរការបង្ហាញរបៀបដែលគ្រាមភាសាគ្រប់គ្រង។",
    ),
    lim: L_SCHED,
    opts: [
      {
        name: "every",
        type: "select",
        default: "day",
        options: ["day", "week", "month", "year"].map((value) => ({ value })),
        desc: T(
          "How often midnight runs: every day, week (Sunday), month (day 1) or year (1 January).",
          "ញឹកញាប់ប៉ុណ្ណា៖ រាល់ថ្ងៃ សប្តាហ៍ (អាទិត្យ) ខែ (ថ្ងៃទី 1) ឬឆ្នាំ (1 មករា)។",
        ),
      },
      ...std(),
    ],
    s: [B, { ...B, every: "month", timezone: "America/Sao_Paulo", dialect: "spring" }],
    rel: ["noon-cron-generator", "daily-cron-generator", "cron-missing-local-time-detector", "cron-macro-inspector"],
    refs: REFS,
    run: (o) => {
      const e = o.choice("every", ["day", "week", "month", "year"] as const, "day");
      return emitSchedule(o, {
        srcs: [e === "day" ? "0 0 * * *" : e === "week" ? "0 0 * * 0" : e === "month" ? "0 0 1 * *" : "0 0 1 1 *"],
        notes: [
          T(
            `Equivalent macro: ${e === "day" ? "@daily or @midnight" : e === "week" ? "@weekly" : e === "month" ? "@monthly" : "@yearly"}.`,
            `macro ស្មើគ្នា៖ ${e === "day" ? "@daily ឬ @midnight" : e === "week" ? "@weekly" : e === "month" ? "@monthly" : "@yearly"}។`,
          ),
        ],
      });
    },
  }),
  "noon-cron-generator": mk({
    kh: "កម្មវិធីបង្កើត cron ពេលថ្ងៃត្រង់",
    ov: T(
      "Builds a cron schedule for noon (12:00) on every day or on the weekdays you choose.",
      "បង្កើតកាលវិភាគ cron សម្រាប់ថ្ងៃត្រង់ (12:00) រាល់ថ្ងៃ ឬថ្ងៃដែលអ្នកជ្រើស។",
    ),
    use: T(
      "Use it for midday digests and lunchtime jobs. Pick the time zone so noon means local noon.",
      "ប្រើសម្រាប់របាយការណ៍ថ្ងៃត្រង់ និងការងារម៉ោងអាហារថ្ងៃត្រង់។ ជ្រើសតំបន់ម៉ោងដើម្បីឱ្យថ្ងៃត្រង់ជាថ្ងៃត្រង់ក្នុងស្រុក។",
    ),
    lim: L_SCHED,
    opts: [days("*"), ...std()],
    s: [B, { ...B, days: "mon-fri", timezone: "Asia/Phnom_Penh" }],
    rel: ["midnight-cron-generator", "morning-cron-generator", "evening-cron-generator", "daily-cron-generator"],
    refs: REFS,
    run: (o) => emitSchedule(o, { srcs: [unixLine("0", "12", "*", "*", dayPart(o))] }),
  }),
  "morning-cron-generator": fixedTimeTool({
    kh: "កម្មវិធីបង្កើត cron ពេលព្រឹក",
    ovEn: "Builds a cron schedule for a morning time (default 08:00) every day or on chosen weekdays and warns if the time is not in the morning.",
    ovKh: "បង្កើតកាលវិភាគ cron សម្រាប់ម៉ោងព្រឹក (លំនាំដើម 08:00) រាល់ថ្ងៃ ឬថ្ងៃដែលបានជ្រើស ហើយព្រមានបើម៉ោងមិនមែនពេលព្រឹក។",
    useEn: "Use it for start-of-day reports and reminders.",
    useKh: "ប្រើសម្រាប់របាយការណ៍ និងការរំលឹកដើមថ្ងៃ។",
    time: "08:00",
    days: true,
    rel: ["noon-cron-generator", "evening-cron-generator", "daily-cron-generator", "weekday-cron-generator"],
    s2: { time: "06:45", days: "mon-fri", dialect: "quartz" },
  }),
  "evening-cron-generator": fixedTimeTool({
    kh: "កម្មវិធីបង្កើត cron ពេលល្ងាច",
    ovEn: "Builds a cron schedule for an evening time (default 18:00) every day or on chosen weekdays.",
    ovKh: "បង្កើតកាលវិភាគ cron សម្រាប់ម៉ោងល្ងាច (លំនាំដើម 18:00) រាល់ថ្ងៃ ឬថ្ងៃដែលបានជ្រើស។",
    useEn: "Use it for end-of-day summaries, backups after closing and evening digests.",
    useKh: "ប្រើសម្រាប់សេចក្តីសង្ខេបចុងថ្ងៃ ការបម្រុងទុកក្រោយបិទ និងរបាយការណ៍ពេលល្ងាច។",
    time: "18:00",
    days: true,
    rel: ["morning-cron-generator", "midnight-cron-generator", "daily-cron-generator", "twice-daily-cron-generator"],
    s2: { time: "21:30", days: "sun-thu", timezone: "Asia/Phnom_Penh" },
  }),
  "specific-date-schedule-generator": mk({
    kh: "កម្មវិធីបង្កើតកាលវិភាគកាលបរិច្ឆេទជាក់លាក់",
    ov: T(
      "Builds a one-time schedule for a single calendar date and time, as a Quartz expression with a year, an EventBridge at() expression and a systemd OnCalendar line.",
      "បង្កើតកាលវិភាគមួយដងសម្រាប់កាលបរិច្ឆេទ និងម៉ោងតែមួយ ជាកន្សោម Quartz មានឆ្នាំ កន្សោម EventBridge at() និងបន្ទាត់ systemd OnCalendar។",
    ),
    use: T(
      "Use it for one-off maintenance and launches. Unix cron has no year field, so the Unix output repeats every year unless you add the shown guard.",
      "ប្រើសម្រាប់ការថែទាំ និងការចាប់ផ្តើមតែមួយដង។ Unix cron គ្មានវាលឆ្នាំ ដូច្នេះលទ្ធផល Unix ធ្វើម្តងទៀតរាល់ឆ្នាំ លុះត្រាតែអ្នកបន្ថែម guard ដែលបានបង្ហាញ។",
    ),
    lim: L_GUARD,
    opts: [strOpt("date", "2026-03-01", "Calendar date YYYY-MM-DD.", "កាលបរិច្ឆេទប្រតិទិន YYYY-MM-DD។"), time("09:30"), ...std("quartz")],
    s: [B, { ...B, date: "2027-02-28", time: "23:45", dialect: "eventbridge" }],
    rel: [
      "yearly-cron-generator",
      "specific-time-cron-generator",
      "cron-boundary-date-tester",
      "cron-to-aws-eventbridge-schedule-converter",
    ],
    refs: ["quartz-crontrigger", "eventbridge-schedule", "systemd-time"],
    run: (o) => {
      const d = (o.str("date", "2026-03-01") ?? "").trim();
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
      if (!m) stop(["The date must look like 2026-03-01.", "កាលបរិច្ឆេទត្រូវមានទម្រង់ដូច 2026-03-01។"]);
      const [y, mo, da] = [Number(m![1]), Number(m![2]), Number(m![3])];
      if (new Date(Date.UTC(y, mo - 1, da)).getUTCDate() !== da || y < 1970 || y > 2199)
        stop([`${d} is not a real calendar date between 1970 and 2199.`, `${d} មិនមែនជាកាលបរិច្ឆេទពិតរវាងឆ្នាំ 1970 និង 2199 ទេ។`]);
      const t = t1(o, "09:30");
      const pad = (n: number) => String(n).padStart(2, "0");
      return emitSchedule(o, {
        src: "quartz",
        srcs: [`${t.s} ${t.m} ${t.h} ${da} ${mo} ? ${y}`],
        notes: [
          T(
            "The expression runs exactly once because of the year field; remove the schedule afterwards.",
            "កន្សោមដំណើរការតែម្តងដោយសារវាលឆ្នាំ ហើយត្រូវលុបកាលវិភាគក្រោយមក។",
          ),
        ],
        extra: [
          {
            title: T(
              "EventBridge Scheduler one-time expression (UTC unless a zone is set on the schedule)",
              "កន្សោមមួយដង EventBridge Scheduler (UTC លុះត្រាតែកំណត់តំបន់លើកាលវិភាគ)",
            ),
            text: `  at(${y}-${pad(mo)}-${pad(da)}T${pad(t.h)}:${pad(t.m)}:${pad(t.s)})`,
          },
          {
            title: T("systemd OnCalendar (one-off)", "systemd OnCalendar (មួយដង)"),
            text: `  OnCalendar=${y}-${pad(mo)}-${pad(da)} ${pad(t.h)}:${pad(t.m)}:${pad(t.s)}`,
          },
          {
            title: T(
              "Unix cron year guard (run the line daily and test the year in a wrapper)",
              "guard ឆ្នាំរបស់ Unix cron (ដំណើរការរាល់ឆ្នាំ ហើយពិនិត្យឆ្នាំក្នុង wrapper)",
            ),
            text: guard(
              `runs only in ${y}`,
              `[ "$(date +%Y)" = "${y}" ] || exit 0`,
              `${t.m} ${t.h} ${da} ${mo} * /usr/local/bin/only-in-${y}.sh /path/to/job`,
            ),
          },
        ],
      });
    },
  }),
  "specific-time-cron-generator": mk({
    kh: "កម្មវិធីបង្កើត cron ម៉ោងជាក់លាក់",
    ov: T(
      "Builds a cron schedule for one exact time of day, with optional seconds, on every day or chosen weekdays.",
      "បង្កើតកាលវិភាគ cron សម្រាប់ម៉ោងពិតប្រាកដមួយក្នុងថ្ងៃ មានវិនាទីស្រេចចិត្ត រាល់ថ្ងៃ ឬថ្ងៃដែលបានជ្រើស។",
    ),
    use: T(
      "Use it when you know the exact time, for example 17:45 or 09:30:15. Seconds need a seconds-capable dialect.",
      "ប្រើពេលអ្នកដឹងម៉ោងពិតប្រាកដ ឧទាហរណ៍ 17:45 ឬ 09:30:15។ វិនាទីត្រូវការគ្រាមភាសាដែលគាំទ្រវិនាទី។",
    ),
    lim: L_SCHED,
    opts: [
      strOpt("time", "17:45", "Exact time HH:MM or HH:MM:SS (24-hour).", "ម៉ោងពិតប្រាកដ HH:MM ឬ HH:MM:SS (២៤ ម៉ោង)។"),
      days("*"),
      ...std(),
    ],
    s: [B, { ...B, time: "09:30:15", dialect: "quartz" }],
    rel: ["multiple-daily-times-cron-generator", "daily-cron-generator", "cron-seconds-field-parser", "twice-daily-cron-generator"],
    refs: REFS,
    run: (o) => {
      const t = t1(o, "17:45");
      return emitSchedule(
        o,
        t.s
          ? { src: "cron6", srcs: [`${t.s} ${t.m} ${t.h} * * ${dayPart(o)}`] }
          : { srcs: [unixLine(String(t.m), String(t.h), "*", "*", dayPart(o))] },
      );
    },
  }),
  "specific-day-of-week-cron-generator": mk({
    kh: "កម្មវិធីបង្កើត cron ថ្ងៃក្នុងសប្តាហ៍ជាក់លាក់",
    ov: T(
      "Builds a cron schedule for chosen days of the week at one or more times, and shows how each dialect numbers the days.",
      "បង្កើតកាលវិភាគ cron សម្រាប់ថ្ងៃក្នុងសប្តាហ៍ដែលបានជ្រើស នៅម៉ោងមួយ ឬច្រើន ហើយបង្ហាញរបៀបដែលគ្រាមភាសានីមួយៗដាក់លេខថ្ងៃ។",
    ),
    use: T(
      "Use it for Monday reports, Friday backups or any combination such as Tuesday and Thursday.",
      "ប្រើសម្រាប់របាយការណ៍ថ្ងៃច័ន្ទ ការបម្រុងទុកថ្ងៃសុក្រ ឬការផ្សំណាមួយដូចជាអង្គារ និងព្រហស្បតិ៍។",
    ),
    lim: T(
      `${L_SCHED[0]} Unix counts Sunday as 0 (or 7), Quartz and EventBridge count Sunday as 1.`,
      `${L_SCHED[1]} Unix រាប់អាទិត្យជា 0 (ឬ 7) Quartz និង EventBridge រាប់អាទិត្យជា 1។`,
    ),
    opts: [
      days("tue,thu"),
      strOpt("times", "10:00", "Time(s) of day, comma separated (HH:MM).", "ម៉ោងក្នុងថ្ងៃ ចែកដោយសញ្ញាក្បៀស (HH:MM)។"),
      ...std(),
    ],
    s: [B, { ...B, days: "sun", times: "00:30,12:30" }],
    rel: ["weekly-cron-generator", "cron-day-of-week-parser", "weekend-cron-generator", "weekday-cron-generator"],
    refs: REFS,
    run: (o) =>
      emitSchedule(o, {
        srcs: timeGroups(parseTimes(o.str("times", "10:00") ?? "")).map((g) =>
          unixLine(compress(g.minutes, 0, 59), compress(g.hours, 0, 23), "*", "*", dayPart(o, "tue,thu")),
        ),
      }),
  }),
  "specific-day-of-month-cron-generator": mk({
    kh: "កម្មវិធីបង្កើត cron ថ្ងៃក្នុងខែជាក់លាក់",
    ov: T(
      "Builds a cron schedule for chosen days of the month and lists the months in which each day exists, so skipped months are visible.",
      "បង្កើតកាលវិភាគ cron សម្រាប់ថ្ងៃក្នុងខែដែលបានជ្រើស ហើយរាយខែដែលថ្ងៃនីមួយៗមាន ដូច្នេះខែដែលត្រូវរំលងអាចមើលឃើញ។",
    ),
    use: T(
      "Use it for billing on the 5th, payroll on the 25th or the 30th, and similar fixed-day jobs.",
      "ប្រើសម្រាប់ការចេញវិក្កយបត្រថ្ងៃទី 5 ប្រាក់ខែថ្ងៃទី 25 ឬ 30 និងការងារថ្ងៃថេរស្រដៀងគ្នា។",
    ),
    lim: L_SCHED,
    opts: [
      strOpt("dom", "5,20", "Days of the month, for example 5,20 or 1-7 (1-31).", "ថ្ងៃក្នុងខែ ឧទាហរណ៍ 5,20 ឬ 1-7 (1-31)។"),
      time("08:00"),
      strOpt(
        "months",
        "*",
        "Months to limit to (1-12), for example 1,4,7,10. Use * for all.",
        "ខែដែលត្រូវកំណត់ (1-12) ឧទាហរណ៍ 1,4,7,10។ ប្រើ * សម្រាប់ទាំងអស់។",
      ),
      ...std(),
    ],
    s: [B, { ...B, dom: "31", time: "23:00" }],
    rel: ["monthly-cron-generator", "last-day-of-month-schedule-generator", "cron-invalid-date-detector", "cron-month-end-schedule-tester"],
    refs: REFS,
    run: (o) => {
      const doms = parseIntList(o.str("dom", "5,20") ?? "", 1, 31, "day of month");
      const t = t1(o, "08:00");
      const monthsText = (o.str("months", "*") ?? "*").trim();
      const months = monthsText === "*" ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] : parseIntList(monthsText, 1, 12, "month");
      const dim = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
      const missing = doms.filter((d) => months.some((m) => d > dim[m - 1]));
      const notes = missing.map((d) => {
        const ms = months.filter((m) => d > dim[m - 1]);
        return T(
          `Day ${d} does not exist in month(s) ${ms.join(", ")}; cron skips them${d === 29 && ms.length === 1 && ms[0] === 2 ? " (29 February runs only in leap years)" : ""}.`,
          `ថ្ងៃទី ${d} មិនមានក្នុងខែ ${ms.join(", ")} ទេ cron រំលងវា${d === 29 && ms.length === 1 && ms[0] === 2 ? " (29 កុម្ភៈ ដំណើរការតែក្នុងឆ្នាំបង្គ្រប់)" : ""}។`,
        );
      });
      return emitSchedule(o, {
        srcs: [unixLine(String(t.m), String(t.h), compress(doms, 1, 31), monthsText === "*" ? "*" : compress(months, 1, 12), "*")],
        notes,
      });
    },
  }),
  "first-day-of-month-cron-generator": fixedTimeTool({
    kh: "កម្មវិធីបង្កើត cron ថ្ងៃទី ១ នៃខែ",
    ovEn: "Builds a cron schedule for the first day of every month at a chosen time.",
    ovKh: "បង្កើតកាលវិភាគ cron សម្រាប់ថ្ងៃទី ១ នៃគ្រប់ខែនៅម៉ោងដែលបានជ្រើស។",
    useEn: "Use it for month-start invoices, resets and reports. It is the same as the @monthly macro when the time is 00:00.",
    useKh: "ប្រើសម្រាប់វិក្កយបត្រដើមខែ ការកំណត់ឡើងវិញ និងរបាយការណ៍។ វាដូចគ្នានឹង macro @monthly ពេលម៉ោងគឺ 00:00។",
    time: "00:00",
    dom: "1",
    rel: [
      "last-day-of-month-schedule-generator",
      "monthly-cron-generator",
      "first-weekday-of-month-schedule-generator",
      "cron-macro-inspector",
    ],
    s2: { time: "06:00", dialect: "quartz" },
  }),
  "last-day-of-month-schedule-generator": mk({
    kh: "កម្មវិធីបង្កើតកាលវិភាគថ្ងៃចុងក្រោយនៃខែ",
    ov: T(
      "Builds a schedule for the last day of every month. Quartz, Spring and EventBridge have L for this; Unix cron needs a day 28-31 line with a wrapper that tests for month end.",
      "បង្កើតកាលវិភាគសម្រាប់ថ្ងៃចុងក្រោយនៃគ្រប់ខែ។ Quartz Spring និង EventBridge មាន L សម្រាប់ការនេះ ហើយ Unix cron ត្រូវការបន្ទាត់ថ្ងៃទី 28-31 ជាមួយ wrapper ដែលពិនិត្យចុងខែ។",
    ),
    use: T(
      "Use it for month-end closing, billing and reports. Fixed day 31 would skip short months, which is why this tool exists.",
      "ប្រើសម្រាប់ការបិទចុងខែ ការចេញវិក្កយបត្រ និងរបាយការណ៍។ ថ្ងៃទី 31 ថេរនឹងរំលងខែខ្លី ដែលជាមូលហេតុនៃឧបករណ៍នេះ។",
    ),
    lim: L_GUARD,
    opts: [time("23:00"), ...std("quartz")],
    s: [B, { ...B, time: "18:30", dialect: "spring" }],
    rel: [
      "first-day-of-month-cron-generator",
      "last-weekday-of-month-schedule-generator",
      "cron-month-end-schedule-tester",
      "quartz-cron-reference",
    ],
    refs: ["quartz-crontrigger", "spring-cronexpression", "eventbridge-cron"],
    run: (o) => {
      const t = t1(o, "23:00");
      const unix = `${t.m} ${t.h} 28-31 * *`;
      return emitSchedule(o, {
        src: "quartz",
        srcs: [`0 ${t.m} ${t.h} L * ?`],
        workaround: {
          title: T("Unix cron workaround", "វិធីដោះស្រាយសម្រាប់ Unix cron"),
          text: guard(
            "runs the command only on the last day of the month",
            `[ "$(date -d tomorrow +%d)" = "01" ] || exit 0`,
            `${unix} /usr/local/bin/last-day-of-month.sh /path/to/job`,
          ),
        },
        extra: [
          {
            title: T("Unix cron: daily test wrapper (review and test before use)", "Unix cron៖ wrapper ពិនិត្យរាល់ថ្ងៃ (ត្រួតពិនិត្យ និងសាកល្បងមុនប្រើ)"),
            text: guard(
              "runs the command only on the last day of the month",
              `[ "$(date -d tomorrow +%d)" = "01" ] || exit 0`,
              `${unix} /usr/local/bin/last-day-of-month.sh /path/to/job`,
            ),
          },
          {
            title: T("systemd OnCalendar", "systemd OnCalendar"),
            text: `  OnCalendar=*-*~01 ${String(t.h).padStart(2, "0")}:${String(t.m).padStart(2, "0")}:00`,
          },
        ],
        notes: [T("`L` means the last day of whatever month it is, including 29 February.", "`L` មានន័យថាថ្ងៃចុងក្រោយនៃខែណាមួយ រួមទាំង 29 កុម្ភៈ។")],
      });
    },
  }),
  "first-weekday-of-month-schedule-generator": mk({
    kh: "កម្មវិធីបង្កើតកាលវិភាគថ្ងៃធ្វើការដំបូងនៃខែ",
    ov: T(
      "Builds a schedule for the first weekday (Monday to Friday) of each month: Quartz and Spring use 1W, Unix cron needs a day 1-3 line with a wrapper.",
      "បង្កើតកាលវិភាគសម្រាប់ថ្ងៃធ្វើការដំបូង (ច័ន្ទដល់សុក្រ) នៃខែនីមួយៗ៖ Quartz និង Spring ប្រើ 1W ហើយ Unix cron ត្រូវការបន្ទាត់ថ្ងៃទី 1-3 ជាមួយ wrapper។",
    ),
    use: T(
      "Use it for month-start payroll and reports that must land on a working day, even when the 1st is a weekend.",
      "ប្រើសម្រាប់ប្រាក់ខែ និងរបាយការណ៍ដើមខែដែលត្រូវធ្លាក់លើថ្ងៃធ្វើការ ទោះថ្ងៃទី 1 ជាចុងសប្តាហ៍។",
    ),
    lim: L_GUARD,
    opts: [time("08:00"), ...std("quartz")],
    s: [B, { ...B, time: "07:00", dialect: "eventbridge", count: 4 }],
    rel: [
      "last-weekday-of-month-schedule-generator",
      "first-day-of-month-cron-generator",
      "nth-weekday-of-month-schedule-generator",
      "cron-business-day-schedule-tester",
    ],
    refs: ["quartz-crontrigger", "spring-cronexpression"],
    run: (o) => {
      const t = t1(o, "08:00");
      const cond = `d=$(date +%d); u=$(date +%u)\n{ [ "$u" -le 5 ] && [ "$d" = "01" ]; } || { [ "$u" = "1" ] && [ "$d" -le "03" ]; } || exit 0`;
      const unix = `${t.m} ${t.h} 1-3 * *`;
      return emitSchedule(o, {
        src: "quartz",
        srcs: [`0 ${t.m} ${t.h} 1W * ?`],
        workaround: {
          title: T("Unix cron workaround", "វិធីដោះស្រាយសម្រាប់ Unix cron"),
          text: guard("runs on the first weekday of the month", cond, `${unix} /usr/local/bin/first-weekday.sh /path/to/job`),
        },
        extra: [
          {
            title: T("Unix cron: day 1-3 wrapper (review and test before use)", "Unix cron៖ wrapper ថ្ងៃទី 1-3 (ត្រួតពិនិត្យ និងសាកល្បងមុនប្រើ)"),
            text: guard("runs on the first weekday of the month", cond, `${unix} /usr/local/bin/first-weekday.sh /path/to/job`),
          },
        ],
        notes: [
          T(
            "Do not write `1-3 * * 1-5` in Unix cron: when both day fields are restricted cron runs when EITHER matches, which would run every weekday.",
            "កុំសរសេរ `1-3 * * 1-5` ក្នុង Unix cron៖ ពេលវាលថ្ងៃទាំងពីរមានកំណត់ cron ដំណើរការពេលណាមួយត្រូវ ដែលនឹងដំណើរការរាល់ថ្ងៃធ្វើការ។",
          ),
        ],
      });
    },
  }),
  "last-weekday-of-month-schedule-generator": mk({
    kh: "កម្មវិធីបង្កើតកាលវិភាគថ្ងៃធ្វើការចុងក្រោយនៃខែ",
    ov: T(
      "Builds a schedule for the last weekday (Monday to Friday) of each month: Quartz, Spring and EventBridge use LW, Unix cron needs a day 28-31 line with a wrapper.",
      "បង្កើតកាលវិភាគសម្រាប់ថ្ងៃធ្វើការចុងក្រោយ (ច័ន្ទដល់សុក្រ) នៃខែនីមួយៗ៖ Quartz Spring និង EventBridge ប្រើ LW ហើយ Unix cron ត្រូវការបន្ទាត់ថ្ងៃទី 28-31 ជាមួយ wrapper។",
    ),
    use: T("Use it for month-end closing that must happen on a working day.", "ប្រើសម្រាប់ការបិទចុងខែដែលត្រូវកើតឡើងលើថ្ងៃធ្វើការ។"),
    lim: L_GUARD,
    opts: [time("17:00"), ...std("quartz")],
    s: [B, { ...B, time: "16:00", count: 4 }],
    rel: [
      "last-day-of-month-schedule-generator",
      "first-weekday-of-month-schedule-generator",
      "weekday-cron-generator",
      "cron-month-end-schedule-tester",
    ],
    refs: ["quartz-crontrigger", "spring-cronexpression", "eventbridge-cron"],
    run: (o) => {
      const t = t1(o, "17:00");
      const cond = `today=$(date +%s)\nfor i in 1 2 3; do\n  n=$(( today + i * 86400 ))\n  if [ "$(date -d @$n +%u)" -le 5 ]; then\n    [ "$(date -d @$n +%d)" -lt "$(date +%d)" ] || exit 0\n    break\n  fi\ndone\n[ "$(date +%u)" -le 5 ] || exit 0`;
      const unix = `${t.m} ${t.h} 26-31 * *`;
      return emitSchedule(o, {
        src: "quartz",
        srcs: [`0 ${t.m} ${t.h} LW * ?`],
        workaround: {
          title: T("Unix cron workaround", "វិធីដោះស្រាយសម្រាប់ Unix cron"),
          text: guard("runs on the last weekday of the month", cond, `${unix} /usr/local/bin/last-weekday.sh /path/to/job`),
        },
        extra: [
          {
            title: T("Unix cron: day 26-31 wrapper (review and test before use)", "Unix cron៖ wrapper ថ្ងៃទី 26-31 (ត្រួតពិនិត្យ និងសាកល្បងមុនប្រើ)"),
            text: guard("runs on the last weekday of the month", cond, `${unix} /usr/local/bin/last-weekday.sh /path/to/job`),
          },
        ],
      });
    },
  }),
  "nth-weekday-of-month-schedule-generator": mk({
    kh: "កម្មវិធីបង្កើតកាលវិភាគថ្ងៃទីប៉ុន្មាននៃខែ",
    ov: T(
      "Builds a schedule for the Nth weekday of the month (for example the second Tuesday) or the last one: Quartz, Spring and EventBridge use #, Unix cron needs a wrapper.",
      "បង្កើតកាលវិភាគសម្រាប់ថ្ងៃទី N នៃខែ (ឧទាហរណ៍ថ្ងៃអង្គារទីពីរ) ឬថ្ងៃចុងក្រោយ៖ Quartz Spring និង EventBridge ប្រើ # ហើយ Unix cron ត្រូវការ wrapper។",
    ),
    use: T(
      "Use it for patch Tuesday, the first Monday review or the last Friday release.",
      "ប្រើសម្រាប់ patch Tuesday ការត្រួតពិនិត្យថ្ងៃច័ន្ទដំបូង ឬការចេញផ្សាយថ្ងៃសុក្រចុងក្រោយ។",
    ),
    lim: L_GUARD,
    opts: [
      {
        name: "nth",
        type: "select",
        default: "2",
        options: ["1", "2", "3", "4", "5", "last"].map((value) => ({ value })),
        desc: T("Which occurrence: 1 to 5, or last.", "លើកទីប៉ុន្មាន៖ 1 ដល់ 5 ឬ last។"),
      },
      strOpt("weekday", "tue", "Weekday name or number 0-6 (0 = Sunday).", "ឈ្មោះថ្ងៃ ឬលេខ 0-6 (0 = អាទិត្យ)។"),
      time("09:00"),
      ...std("quartz"),
    ],
    s: [B, { ...B, nth: "last", weekday: "fri", time: "15:00", count: 4 }],
    rel: [
      "first-weekday-of-month-schedule-generator",
      "last-weekday-of-month-schedule-generator",
      "cron-day-of-week-parser",
      "cron-leap-year-schedule-tester",
    ],
    refs: ["quartz-crontrigger", "spring-cronexpression", "eventbridge-cron"],
    run: (o) => {
      const t = t1(o);
      const w = parseDays(o.str("weekday", "tue") ?? "tue");
      if (w.length !== 1) stop(["Give exactly one weekday.", "សូមផ្តល់ថ្ងៃក្នុងសប្តាហ៍តែមួយ។"]);
      const nth = o.choice("nth", ["1", "2", "3", "4", "5", "last"] as const, "2");
      const q = w[0] + 1;
      const src = `0 ${t.m} ${t.h} ? * ${nth === "last" ? `${q}L` : `${q}#${nth}`}`;
      const cond =
        nth === "last"
          ? `[ $(( $(date +%-d) + 7 )) -gt "$(date -d "$(date +%Y-%m-01) +1 month -1 day" +%d)" ] || exit 0`
          : `[ $(( ($(date +%-d) - 1) / 7 + 1 )) -eq ${nth} ] || exit 0`;
      const unix = `${t.m} ${t.h} * * ${w[0]}`;
      return emitSchedule(o, {
        src: "quartz",
        srcs: [src],
        workaround: {
          title: T("Unix cron workaround", "វិធីដោះស្រាយសម្រាប់ Unix cron"),
          text: guard("runs only on the requested occurrence of the weekday", cond, `${unix} /usr/local/bin/nth-weekday.sh /path/to/job`),
        },
        extra: [
          {
            title: T(
              "Unix cron: weekly line with a counting wrapper (review and test before use)",
              "Unix cron៖ បន្ទាត់ប្រចាំសប្តាហ៍ជាមួយ wrapper រាប់ (ត្រួតពិនិត្យ និងសាកល្បងមុនប្រើ)",
            ),
            text: guard("runs only on the requested occurrence of the weekday", cond, `${unix} /usr/local/bin/nth-weekday.sh /path/to/job`),
          },
        ],
        notes:
          nth === "5"
            ? [T("A fifth occurrence exists in only some months; the other months are skipped.", "លើកទីប្រាំមានតែក្នុងខែខ្លះ ហើយខែផ្សេងត្រូវរំលង។")]
            : [],
      });
    },
  }),
  "multiple-daily-times-cron-generator": mk({
    kh: "កម្មវិធីបង្កើត cron ច្រើនម៉ោងក្នុងមួយថ្ងៃ",
    ov: T(
      "Builds the smallest set of cron expressions for any list of times of day, grouping times that share minutes or hours.",
      "បង្កើតសំណុំកន្សោម cron តូចបំផុតសម្រាប់បញ្ជីម៉ោងណាមួយក្នុងថ្ងៃ ដោយដាក់ម៉ោងដែលចែករំលែកនាទី ឬម៉ោងជាក្រុម។",
    ),
    use: T(
      "Use it for schedules such as 06:00, 12:30 and 18:45 where one expression cannot match all times.",
      "ប្រើសម្រាប់កាលវិភាគដូចជា 06:00 12:30 និង 18:45 ដែលកន្សោមតែមួយមិនអាចត្រូវគ្រប់ម៉ោង។",
    ),
    lim: T(
      `${L_SCHED[0]} When the times do not share a pattern the result is several lines that run together as one schedule.`,
      `${L_SCHED[1]} ពេលម៉ោងមិនចែករំលែកលំនាំ លទ្ធផលគឺបន្ទាត់ច្រើនដែលដំណើរការរួមគ្នាជាកាលវិភាគតែមួយ។`,
    ),
    opts: [
      strOpt(
        "times",
        "06:00,12:30,18:45",
        "Times of day separated by commas (HH:MM), up to 500.",
        "ម៉ោងក្នុងថ្ងៃ ចែកដោយសញ្ញាក្បៀស (HH:MM) អតិបរមា 500។",
      ),
      days("*"),
      ...std(),
    ],
    s: [B, { ...B, times: "09:00,09:30,10:00,10:30", days: "mon-fri" }],
    rel: [
      "twice-daily-cron-generator",
      "specific-time-cron-generator",
      "custom-time-range-cron-generator",
      "cron-execution-time-calculator",
    ],
    refs: REFS,
    run: (o) =>
      emitSchedule(o, {
        srcs: timeGroups(parseTimes(o.str("times", "06:00,12:30,18:45") ?? "")).map((g) =>
          unixLine(compress(g.minutes, 0, 59), compress(g.hours, 0, 23), "*", "*", dayPart(o)),
        ),
      }),
  }),
  "custom-interval-schedule-generator": mk({
    kh: "កម្មវិធីបង្កើតកាលវិភាគចន្លោះផ្ទាល់ខ្លួន",
    ov: T(
      "Builds a schedule for every N seconds, minutes, hours or days and measures the real gaps over a year, because cron intervals restart at the start of each larger unit.",
      "បង្កើតកាលវិភាគសម្រាប់រាល់ N វិនាទី នាទី ម៉ោង ឬថ្ងៃ ហើយវាស់ចន្លោះពិតក្នុងមួយឆ្នាំ ព្រោះចន្លោះ cron ចាប់ផ្តើមឡើងវិញនៅដើមឯកតាធំជាង។",
    ),
    use: T(
      "Use it to see whether an interval such as every 7 minutes or every 10 days is as even as you expect. It is not: the gap analysis shows the shorter gap.",
      "ប្រើដើម្បីមើលថាចន្លោះដូចជារាល់ 7 នាទី ឬរាល់ 10 ថ្ងៃស្មើគ្នាដូចអ្នកគិតឬទេ។ វាមិនស្មើទេ ហើយការវិភាគចន្លោះបង្ហាញចន្លោះខ្លីជាង។",
    ),
    lim: T(
      `${L_SCHED[0]} "Every 10 days" means days 1, 11, 21, 31 of each month, not a continuous 10-day cycle.`,
      `${L_SCHED[1]} "រាល់ 10 ថ្ងៃ" មានន័យថាថ្ងៃទី 1 11 21 31 នៃខែនីមួយៗ មិនមែនវដ្ត 10 ថ្ងៃបន្តបន្ទាប់ទេ។`,
    ),
    opts: [
      {
        name: "unit",
        type: "select",
        default: "minutes",
        options: ["seconds", "minutes", "hours", "days"].map((value) => ({ value })),
        desc: T("Unit of the interval.", "ឯកតានៃចន្លោះ។"),
      },
      numOpt(
        "every",
        7,
        1,
        59,
        "Interval size (seconds and minutes up to 59, hours up to 23, days up to 31).",
        "ទំហំចន្លោះ (វិនាទី និងនាទីដល់ 59 ម៉ោងដល់ 23 ថ្ងៃដល់ 31)។",
      ),
      ...std(),
    ],
    s: [
      { ...B, count: 6 },
      { ...B, unit: "days", every: 10, count: 6 },
    ],
    rel: [
      "every-n-hours-cron-generator",
      "cron-schedule-gap-analyzer",
      "cron-minimum-execution-interval-calculator",
      "cron-maximum-execution-interval-calculator",
    ],
    refs: REFS,
    run: (o) => {
      const unit = o.choice("unit", ["seconds", "minutes", "hours", "days"] as const, "minutes");
      const n = o.int("every", 7, 1, 59);
      const lim = unit === "hours" ? 23 : unit === "days" ? 31 : 59;
      if (n > lim) stop([`For ${unit} the interval can be at most ${lim}.`, `សម្រាប់ ${unit} ចន្លោះអតិបរមា ${lim}។`]);
      const step = n === 1 ? "*" : `*/${n}`;
      const src =
        unit === "seconds"
          ? `${step} * * * * *`
          : unit === "minutes"
            ? `${step} * * * *`
            : unit === "hours"
              ? `0 ${step} * * *`
              : `0 0 ${step} * *`;
      const dialect = unit === "seconds" ? "cron6" : "unix";
      const { zone } = readZone(o, null);
      const from = readWhen(o, "from", zone, now());
      const runs = nextRuns(parseCron(src, dialect).cron!, from, 1000, { zone, maxYears: 2 });
      const st = intervalStats(runs);
      return emitSchedule(o, {
        src: dialect,
        srcs: [src],
        extra: [
          {
            title: T("Real gaps (next 1000 runs)", "ចន្លោះពិត (1000 ការដំណើរការបន្ទាប់)"),
            text: `  min ${duration(st.min)}, max ${duration(st.max)}, average ${duration(st.avg)}\n${st.distinct.map((g) => `  ${duration(g.gap)} x ${g.times}`).join("\n")}`,
          },
        ],
        notes: [
          T(
            "Gaps are not all equal when the interval does not divide the larger unit (60 seconds/minutes, 24 hours, or the length of the month).",
            "ចន្លោះមិនស្មើគ្នាទាំងអស់ពេលចន្លោះមិនចែកឯកតាធំជាង (60 វិនាទី/នាទី 24 ម៉ោង ឬប្រវែងខែ)។",
          ),
        ],
      });
    },
  }),
  "custom-time-range-cron-generator": mk({
    kh: "កម្មវិធីបង្កើត cron ចន្លោះម៉ោងផ្ទាល់ខ្លួន",
    ov: T(
      "Builds the exact cron expressions for 'every N minutes from HH:MM to HH:MM', including a closing time that is not on the hour.",
      "បង្កើតកន្សោម cron ពិតប្រាកដសម្រាប់ 'រាល់ N នាទីពី HH:MM ដល់ HH:MM' រួមទាំងម៉ោងបិទដែលមិនមែនម៉ោងគត់។",
    ),
    use: T(
      "Use it for windows such as 08:30 to 17:45 every 15 minutes, where a single hour range would run too early or too late.",
      "ប្រើសម្រាប់ចន្លោះដូចជា 08:30 ដល់ 17:45 រាល់ 15 នាទី ដែលជួរម៉ោងតែមួយនឹងដំណើរការលឿន ឬយឺតពេក។",
    ),
    lim: L_SCHED,
    opts: [
      strOpt("start", "08:30", "First run of the window (HH:MM).", "ការដំណើរការដំបូងនៃចន្លោះ (HH:MM)។"),
      strOpt("end", "17:45", "Last allowed time of the window (HH:MM, inclusive).", "ម៉ោងចុងក្រោយដែលអនុញ្ញាតនៃចន្លោះ (HH:MM រួមបញ្ចូល)។"),
      numOpt("every", 15, 1, 720, "Minutes between runs.", "នាទីរវាងការដំណើរការ។"),
      days("mon-fri"),
      ...std(),
    ],
    s: [B, { ...B, start: "09:15", end: "11:45", every: 30, days: "*", count: 5 }],
    rel: [
      "business-hours-cron-generator",
      "multiple-daily-times-cron-generator",
      "cron-execution-window-calculator",
      "cron-schedule-coverage-analyzer",
    ],
    refs: REFS,
    run: (o) => {
      const a = parseTimes(o.str("start", "08:30") ?? "")[0];
      const b = parseTimes(o.str("end", "17:45") ?? "")[0];
      const n = o.int("every", 15, 1, 720);
      const from = a.h * 60 + a.m;
      const to = b.h * 60 + b.m;
      if (to < from)
        stop([
          "The end of the window is before its start; for a window across midnight make two schedules.",
          "ចុងនៃចន្លោះមុនពេលចាប់ផ្តើម សម្រាប់ចន្លោះឆ្លងអធ្រាត្រ សូមបង្កើតកាលវិភាគពីរ។",
        ]);
      const ts: { h: number; m: number }[] = [];
      for (let t = from; t <= to; t += n) ts.push({ h: Math.floor(t / 60), m: t % 60 });
      return emitSchedule(o, {
        srcs: timeGroups(ts).map((g) => unixLine(compress(g.minutes, 0, 59), compress(g.hours, 0, 23), "*", "*", dayPart(o, "mon-fri"))),
        notes: [T(`${ts.length} runs per day.`, `${ts.length} ដងក្នុងមួយថ្ងៃ។`)],
      });
    },
  }),
  "seasonal-schedule-generator": mk({
    kh: "កម្មវិធីបង្កើតកាលវិភាគតាមរដូវ",
    ov: T(
      "Builds a schedule that only runs in the months of a season: spring, summer, autumn, winter (northern or southern hemisphere), the Cambodian wet or dry season, or your own list of months.",
      "បង្កើតកាលវិភាគដែលដំណើរការតែក្នុងខែនៃរដូវ៖ និទាឃរដូវ រដូវក្តៅ រដូវស្លឹកឈើជ្រុះ រដូវរងា (ឧត្តរគោល ឬទក្សិណគោល) រដូវវស្សា ឬរដូវប្រាំងរបស់កម្ពុជា ឬបញ្ជីខែផ្ទាល់ខ្លួន។",
    ),
    use: T(
      "Use it for seasonal jobs such as irrigation reminders, heating checks or campaign periods.",
      "ប្រើសម្រាប់ការងារតាមរដូវដូចជាការរំលឹកស្រោចស្រព ការពិនិត្យកំដៅ ឬរយៈពេលយុទ្ធនាការ។",
    ),
    lim: T(
      `${L_SCHED[0]} Seasons use whole calendar months (meteorological seasons), not the astronomical start dates; the Cambodian wet season is taken as May to October.`,
      `${L_SCHED[1]} រដូវប្រើខែប្រតិទិនទាំងមូល (រដូវឧតុនិយម) មិនមែនកាលបរិច្ឆេទចាប់ផ្តើមតារាសាស្ត្រទេ ហើយរដូវវស្សាកម្ពុជាត្រូវយកពីខែឧសភាដល់តុលា។`,
    ),
    opts: [
      {
        name: "season",
        type: "select",
        default: "summer",
        options: ["spring", "summer", "autumn", "winter", "wet", "dry", "custom"].map((value) => ({ value })),
        desc: T(
          "Season (wet and dry are the Cambodian seasons) or custom to use the months option.",
          "រដូវ (wet និង dry ជារដូវកម្ពុជា) ឬ custom ដើម្បីប្រើជម្រើសខែ។",
        ),
      },
      {
        name: "hemisphere",
        type: "select",
        default: "north",
        options: ["north", "south"].map((value) => ({ value })),
        desc: T("Hemisphere for spring, summer, autumn and winter.", "អឌ្ឍគោលសម្រាប់និទាឃរដូវ រដូវក្តៅ រដូវស្លឹកឈើជ្រុះ និងរដូវរងា។"),
      },
      strOpt(
        "months",
        "6-8",
        "Months (1-12) when the season is custom, for example 6-8 or 11,12,1.",
        "ខែ (1-12) ពេលរដូវជា custom ឧទាហរណ៍ 6-8 ឬ 11,12,1។",
      ),
      time("06:00"),
      days("*"),
      ...std(),
    ],
    s: [B, { ...B, season: "wet", time: "05:30", timezone: "Asia/Phnom_Penh" }],
    rel: ["quarterly-cron-generator", "monthly-cron-generator", "daily-cron-generator", "cron-yearly-schedule-visualizer"],
    refs: REFS,
    run: (o) => {
      const s = o.choice("season", ["spring", "summer", "autumn", "winter", "wet", "dry", "custom"] as const, "summer");
      const south = o.choice("hemisphere", ["north", "south"] as const, "north") === "south";
      const north: Record<string, number[]> = { spring: [3, 4, 5], summer: [6, 7, 8], autumn: [9, 10, 11], winter: [12, 1, 2] };
      const flip: Record<string, string> = { spring: "autumn", summer: "winter", autumn: "spring", winter: "summer" };
      let months: number[];
      if (s === "wet") months = [5, 6, 7, 8, 9, 10];
      else if (s === "dry") months = [11, 12, 1, 2, 3, 4];
      else if (s === "custom") months = parseIntList(o.str("months", "6-8") ?? "", 1, 12, "month");
      else months = north[south ? flip[s] : s];
      const t = t1(o, "06:00");
      return emitSchedule(o, {
        srcs: [
          unixLine(
            String(t.m),
            String(t.h),
            "*",
            compress(
              [...months].sort((a, b) => a - b),
              1,
              12,
            ),
            dayPart(o),
          ),
        ],
      });
    },
  }),
  "holiday-aware-schedule-generator": mk({
    kh: "កម្មវិធីបង្កើតកាលវិភាគដឹងថ្ងៃឈប់សម្រាក",
    ov: T(
      "Builds a weekday schedule that skips the holiday dates you list: cron itself cannot know holidays, so the tool gives a wrapper script that checks a holiday file and shows the run times with holidays removed.",
      "បង្កើតកាលវិភាគថ្ងៃធ្វើការដែលរំលងកាលបរិច្ឆេទថ្ងៃឈប់សម្រាកដែលអ្នករាយ៖ cron មិនអាចដឹងថ្ងៃឈប់សម្រាកទេ ដូច្នេះឧបករណ៍ផ្តល់ស្គ្រីប wrapper ដែលពិនិត្យឯកសារថ្ងៃឈប់សម្រាក និងបង្ហាញម៉ោងដំណើរការដោយដកថ្ងៃឈប់សម្រាក។",
    ),
    use: T(
      "Use it for business-day jobs that must not run on public holidays. You supply the dates; the tool does not know any country's holidays.",
      "ប្រើសម្រាប់ការងារថ្ងៃធ្វើការដែលមិនត្រូវដំណើរការថ្ងៃឈប់សម្រាកសាធារណៈ។ អ្នកផ្តល់កាលបរិច្ឆេទ ហើយឧបករណ៍មិនស្គាល់ថ្ងៃឈប់សម្រាករបស់ប្រទេសណាមួយទេ។",
    ),
    lim: L_GUARD,
    opts: [
      days("mon-fri"),
      time("08:00"),
      {
        name: "holidays",
        type: "textarea",
        default: "2026-01-20\n2026-04-14",
        desc: T(
          "Holiday dates, one per line or comma separated, as YYYY-MM-DD.",
          "កាលបរិច្ឆេទថ្ងៃឈប់សម្រាក មួយក្នុងមួយបន្ទាត់ ឬចែកដោយសញ្ញាក្បៀស ជា YYYY-MM-DD។",
        ),
      },
      ...std(),
    ],
    s: [
      { ...B, count: 4, holidays: "2026-01-16" },
      { ...B, days: "mon-sat", time: "07:15", holidays: "2026-01-16\n2026-01-19", count: 5 },
    ],
    rel: ["working-days-cron-generator", "weekday-cron-generator", "cron-business-day-schedule-tester", "cron-job-dependency-generator"],
    refs: REFS,
    run: (o) => {
      const t = t1(o, "08:00");
      const hol = new Set((o.str("holidays", "") ?? "").split(/[\s,;]+/).filter(Boolean));
      for (const h of hol)
        if (!/^\d{4}-\d{2}-\d{2}$/.test(h) || new Date(`${h}T00:00:00Z`).toISOString().slice(0, 10) !== h)
          stop([`"${h}" is not a date; use YYYY-MM-DD.`, `"${h}" មិនមែនជាកាលបរិច្ឆេទទេ សូមប្រើ YYYY-MM-DD។`]);
      if (hol.size > 1000) stop(["Too many holiday dates (at most 1000).", "កាលបរិច្ឆេទថ្ងៃឈប់សម្រាកច្រើនពេក (អតិបរមា 1000)។"]);
      const src = unixLine(String(t.m), String(t.h), "*", "*", dayPart(o, "mon-fri"));
      const list = [...hol].sort().join("\n");
      return emitSchedule(o, {
        srcs: [src],
        runs: (from, count, zone) => {
          const c = parseCron(src, "unix").cron!;
          return nextRuns(c, from, 1000, { zone })
            .filter((r) => !hol.has(r.local.slice(0, 10)))
            .slice(0, count);
        },
        extra: [
          {
            title: T(
              "Wrapper script and holiday file (review and test before use)",
              "ស្គ្រីប wrapper និងឯកសារថ្ងៃឈប់សម្រាក (ត្រួតពិនិត្យ និងសាកល្បងមុនប្រើ)",
            ),
            text: guard(
              "skips the run on dates listed in the holiday file",
              `holidays="\${HOLIDAYS_FILE:-/etc/cron-holidays.txt}"\n! grep -qx "$(date +%F)" "$holidays" || exit 0`,
              `${src} HOLIDAYS_FILE=/etc/cron-holidays.txt /usr/local/bin/skip-holidays.sh /path/to/job\n\n# /etc/cron-holidays.txt (one date per line):\n${list}`,
            ),
          },
        ],
        notes: [
          T(
            "The run list already has the holiday dates removed; the real cron line still fires on them, so the wrapper is required.",
            "បញ្ជីការដំណើរការបានដកកាលបរិច្ឆេទថ្ងៃឈប់សម្រាករួចហើយ ប៉ុន្តែបន្ទាត់ cron ពិតនៅតែដំណើរការលើថ្ងៃទាំងនោះ ដូច្នេះត្រូវការ wrapper។",
          ),
        ],
      });
    },
  }),
};
