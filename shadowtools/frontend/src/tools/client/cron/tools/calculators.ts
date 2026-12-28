/* Cron execution calculators: next and previous runs, counts, intervals, windows, missed runs, capacity and runtime overlap. */
import { T, mk, FROM } from "../core/a-kit";
import { frequency } from "../core/a-analyze";
import { DIALECT_NAMES } from "../core/cron-dialects";
import { countRuns, nextRuns, prevRuns, runsBetween } from "../core/cron-next";
import {
  boolOpt,
  duration,
  explainText,
  fmtInstant,
  fmtRun,
  intervalStats,
  loadCron,
  numOpt,
  parseWhen,
  readWhen,
  runList,
  say,
  toOpt,
} from "../core/cron-common";
import { now } from "../core/clock";
import { out, type CronTool } from "../core/spec";
import { calculatorMoreTools } from "./calculators-more";
import { CREFS, CS, L_CALC, cbase } from "../core/a-calc";

function countTool(
  slug: string,
  kh: string,
  unit: "hour" | "day" | "week" | "month" | "year",
  rel: string[],
  samples: [string, string],
): CronTool {
  const ms = { hour: 3_600_000, day: 86_400_000, week: 7 * 86_400_000, month: 30.436875 * 86_400_000, year: 365.2425 * 86_400_000 }[unit];
  const th = { hour: ["ម៉ោង"], day: ["ថ្ងៃ"], week: ["សប្តាហ៍"], month: ["ខែ"], year: ["ឆ្នាំ"] }[unit][0];
  return mk({
    kh,
    ov: T(
      `Counts how many times a cron schedule runs per ${unit}: the exact number in the next ${unit === "month" ? "30 days" : unit === "year" ? "365 days" : `${unit}`} from the reference time and the long-run average.`,
      `រាប់ចំនួនដងដែលកាលវិភាគ cron ដំណើរការក្នុងមួយ${th}៖ ចំនួនពិតក្នុង${th}ខាងមុខពីម៉ោងយោង និងមធ្យមរយៈពេលវែង។`,
    ),
    use: T(
      `Use it to size ${unit}ly load, quotas and costs of a scheduled job.`,
      `ប្រើដើម្បីកំណត់ទំហំបន្ទុក កូតា និងថ្លៃដើមក្នុងមួយ${th}នៃការងារដែលបានកំណត់ពេល។`,
    ),
    lim: L_CALC,
    opts: cbase(),
    s: CS(samples[0], samples[1]),
    rel,
    refs: CREFS,
    input: true,
    run: (o, text) => {
      const l = loadCron(o, text);
      const span = unit === "month" ? 30 * 86_400_000 : ms;
      const exact = countRuns(l.c, l.from, l.from + Math.round(span), { zone: l.zone });
      const f = frequency(l.c, l.zone, l.from);
      const avg = { hour: f.perDay / 24, day: f.perDay, week: f.perWeek, month: f.perMonth, year: f.perYear }[unit];
      const r = Math.round(avg * 1000) / 1000;
      return out(
        [
          `${say(["Expression", "កន្សោម"], l.lang)}: ${l.expr}`,
          explainText(l.c, l.lang),
          "",
          `${say([`Runs in the next ${unit === "month" ? "30 days" : unit === "year" ? "365 days" : unit}`, `ការដំណើរការក្នុង${th}ខាងមុខ`], l.lang)} (${fmtInstant(l.from, l.zone).split("  ")[0]}): ${exact}`,
          `${say([`Average per ${unit} over a year`, `មធ្យមក្នុងមួយ${th}ក្នុងរយៈមួយឆ្នាំ`], l.lang)}: ${r}`,
          `${say(["Per year (exact)", "ក្នុងមួយឆ្នាំ (ពិត)"], l.lang)}: ${f.perYear}`,
        ].join("\n"),
        `executions-per-${unit}.txt`,
        { count: exact },
      );
    },
  });
}

export const calculatorTools: Record<string, CronTool> = {
  "cron-next-execution-calculator": mk({
    kh: "កម្មវិធីគណនាការដំណើរការបន្ទាប់ cron",
    ov: T(
      "Finds the next time a cron expression fires after a reference time, in the chosen time zone, with the UTC instant and any daylight saving note.",
      "រកពេលបន្ទាប់ដែលកន្សោម cron ដំណើរការបន្ទាប់ពីម៉ោងយោង ក្នុងតំបន់ម៉ោងដែលបានជ្រើស ជាមួយ UTC និងកំណត់ចំណាំម៉ោងរដូវក្តៅ។",
    ),
    use: T(
      "Use it to check when a job will really start next, for example before a release or a maintenance window.",
      "ប្រើដើម្បីពិនិត្យថាការងារនឹងចាប់ផ្តើមពិតពេលណាបន្ទាប់ ឧទាហរណ៍មុនការចេញផ្សាយ ឬបង្អួចថែទាំ។",
    ),
    lim: L_CALC,
    opts: cbase(),
    s: CS("30 2 * * *", "0 0 29 2 *", { timezone: "Europe/London" }),
    rel: [
      "cron-next-n-executions-calculator",
      "cron-previous-execution-calculator",
      "cron-time-until-next-execution",
      "cron-expression-explainer",
    ],
    refs: CREFS,
    input: true,
    run: (o, text) => {
      const l = loadCron(o, text);
      const r = nextRuns(l.c, l.from, 1, { zone: l.zone });
      return out(
        [
          `Expression: ${l.expr}`,
          `From: ${fmtInstant(l.from, l.zone)}`,
          "",
          r[0]
            ? `${say(["Next run", "ការដំណើរការបន្ទាប់"], l.lang)}: ${fmtRun(r[0], l.lang)}\n${say(["In", "ក្នុងរយៈពេល"], l.lang)}: ${duration(r[0].utc - l.from, l.lang)}`
            : say(["No run in the next 100 years.", "គ្មានការដំណើរការក្នុង 100 ឆ្នាំខាងមុខ។"], l.lang),
        ].join("\n"),
        "next-execution.txt",
      );
    },
  }),
  "cron-previous-execution-calculator": mk({
    kh: "កម្មវិធីគណនាការដំណើរការមុន cron",
    ov: T(
      "Finds the last time a cron expression fired before a reference time, so you can tell whether a run should already have happened.",
      "រកពេលចុងក្រោយដែលកន្សោម cron ដំណើរការមុនម៉ោងយោង ដើម្បីដឹងថាការដំណើរការគួរតែបានកើតឡើងរួចហើយឬអត់។",
    ),
    use: T(
      "Use it when a job looks stale and you want to know when it should last have run.",
      "ប្រើពេលការងារមើលទៅហួសពេល ហើយអ្នកចង់ដឹងថាវាគួរដំណើរការចុងក្រោយពេលណា។",
    ),
    lim: L_CALC,
    opts: cbase(),
    s: CS("0 */6 * * *", "0 9 * * 1-5"),
    rel: [
      "cron-previous-n-executions-calculator",
      "cron-next-execution-calculator",
      "cron-time-since-last-scheduled-execution",
      "cron-missed-schedule-calculator",
    ],
    refs: CREFS,
    input: true,
    run: (o, text) => {
      const l = loadCron(o, text);
      const r = prevRuns(l.c, l.from, 1, { zone: l.zone });
      return out(
        [
          `Expression: ${l.expr}`,
          `From: ${fmtInstant(l.from, l.zone)}`,
          "",
          r[0]
            ? `${say(["Previous run", "ការដំណើរការមុន"], l.lang)}: ${fmtRun(r[0], l.lang)}\n${say(["Ago", "មុន"], l.lang)}: ${duration(l.from - r[0].utc, l.lang)}`
            : say(["No earlier run found within 100 years.", "រកមិនឃើញការដំណើរការមុនក្នុង 100 ឆ្នាំទេ។"], l.lang),
        ].join("\n"),
        "previous-execution.txt",
      );
    },
  }),
  "cron-next-n-executions-calculator": mk({
    kh: "កម្មវិធីគណនាការដំណើរការបន្ទាប់ N ដង cron",
    ov: T(
      "Lists the next N run times (up to 1000) of a cron expression in the chosen time zone, with UTC and daylight saving notes.",
      "រាយម៉ោងដំណើរការបន្ទាប់ N ដង (រហូតដល់ 1000) នៃកន្សោម cron ក្នុងតំបន់ម៉ោងដែលបានជ្រើស ជាមួយ UTC និងកំណត់ចំណាំម៉ោងរដូវក្តៅ។",
    ),
    use: T(
      "Use it to preview a schedule, copy dates into a calendar or compare two schedules.",
      "ប្រើដើម្បីមើលកាលវិភាគជាមុន ចម្លងកាលបរិច្ឆេទទៅប្រតិទិន ឬប្រៀបធៀបកាលវិភាគពីរ។",
    ),
    lim: L_CALC,
    opts: [...cbase(), numOpt("count", 10, 1, 1000, "How many runs to list.", "ចំនួនការដំណើរការដែលត្រូវរាយ។")],
    s: [
      { input: "*/20 8-18 * * 1-5", from: FROM, count: 6 },
      { input: "0 0 0 L * ?", from: FROM, dialect: "quartz", count: 6 },
    ],
    rel: [
      "cron-previous-n-executions-calculator",
      "cron-next-execution-calculator",
      "cron-execution-date-calculator",
      "cron-expression-explainer",
    ],
    refs: CREFS,
    input: true,
    run: (o, text) => {
      const l = loadCron(o, text);
      const rs = nextRuns(l.c, l.from, o.int("count", 10, 1, 1000), { zone: l.zone });
      return out(
        [`Expression: ${l.expr}`, `From: ${fmtInstant(l.from, l.zone)}  (${l.zoneName})`, "", runList(rs, l.lang)].join("\n"),
        "next-executions.txt",
        { runs: rs.length },
      );
    },
  }),
  "cron-previous-n-executions-calculator": mk({
    kh: "កម្មវិធីគណនាការដំណើរការមុន N ដង cron",
    ov: T(
      "Lists the last N run times (up to 1000) before a reference time, newest first.",
      "រាយម៉ោងដំណើរការ N ដងចុងក្រោយ (រហូតដល់ 1000) មុនម៉ោងយោង ថ្មីបំផុតមុន។",
    ),
    use: T(
      "Use it to build the expected run history of a job and compare it with its logs.",
      "ប្រើដើម្បីបង្កើតប្រវត្តិដំណើរការដែលរំពឹងទុកនៃការងារ ហើយប្រៀបធៀបជាមួយកំណត់ហេតុ។",
    ),
    lim: L_CALC,
    opts: [...cbase(), numOpt("count", 10, 1, 1000, "How many runs to list.", "ចំនួនការដំណើរការដែលត្រូវរាយ។")],
    s: CS("0 3 * * *", "15 */4 * * *", { count: 5 }),
    rel: [
      "cron-next-n-executions-calculator",
      "cron-previous-execution-calculator",
      "cron-missed-schedule-calculator",
      "cron-execution-date-calculator",
    ],
    refs: CREFS,
    input: true,
    run: (o, text) => {
      const l = loadCron(o, text);
      const rs = prevRuns(l.c, l.from, o.int("count", 10, 1, 1000), { zone: l.zone });
      return out(
        [`Expression: ${l.expr}`, `Before: ${fmtInstant(l.from, l.zone)}  (${l.zoneName})`, "", runList(rs, l.lang)].join("\n"),
        "previous-executions.txt",
        { runs: rs.length },
      );
    },
  }),
  "cron-execution-date-calculator": mk({
    kh: "កម្មវិធីគណនាកាលបរិច្ឆេទដំណើរការ cron",
    ov: T(
      "Lists the calendar dates on which a schedule runs between two dates, with the number of runs on each date.",
      "រាយកាលបរិច្ឆេទប្រតិទិនដែលកាលវិភាគដំណើរការរវាងកាលបរិច្ឆេទពីរ ជាមួយចំនួនការដំណើរការនៅកាលបរិច្ឆេទនីមួយៗ។",
    ),
    use: T(
      "Use it to see which days a monthly or weekly job lands on, for example around holidays.",
      "ប្រើដើម្បីមើលថាការងារប្រចាំខែ ឬសប្តាហ៍ធ្លាក់លើថ្ងៃណា ឧទាហរណ៍ជុំវិញថ្ងៃបុណ្យ។",
    ),
    lim: L_CALC,
    opts: [...cbase(), toOpt],
    s: [
      { input: "0 0 8 L * ?", from: FROM, dialect: "quartz", to: "2026-04-01 00:00" },
      { input: "30 6 * * 1", from: FROM, to: "2026-04-01 00:00" },
    ],
    rel: [
      "cron-execution-time-calculator",
      "cron-next-n-executions-calculator",
      "cron-execution-count-calculator",
      "cron-expression-explainer",
    ],
    refs: CREFS,
    input: true,
    run: (o, text) => {
      const l = loadCron(o, text);
      const to = readWhen(o, "to", l.zone, l.from + 90 * 86_400_000);
      const rs = runsBetween(l.c, l.from, to, 1000, { zone: l.zone }).runs;
      const days = new Map<string, number>();
      for (const r of rs) days.set(r.local.slice(0, 10), (days.get(r.local.slice(0, 10)) ?? 0) + 1);
      return out(
        [
          `${say(["Expression", "កន្សោម"], l.lang)}: ${l.expr}`,
          `${fmtInstant(l.from, l.zone).split("  ")[0]} -> ${fmtInstant(to, l.zone).split("  ")[0]}`,
          `${days.size} ${say(["days with runs", "ថ្ងៃមានការដំណើរការ"], l.lang)}, ${rs.length}${rs.length >= 1000 ? "+" : ""} ${say(["runs", "ដង"], l.lang)}`,
          "",
          ...[...days].slice(0, 400).map(([d, n]) => `${d}  x ${n}`),
        ].join("\n"),
        "execution-dates.txt",
        { days: days.size },
      );
    },
  }),
  "cron-execution-time-calculator": mk({
    kh: "កម្មវិធីគណនាម៉ោងដំណើរការ cron",
    ov: T(
      "Lists the distinct times of day at which a schedule runs on a normal day and how many there are, with the first and last run of the day.",
      "រាយម៉ោងផ្សេងៗក្នុងថ្ងៃដែលកាលវិភាគដំណើរការក្នុងថ្ងៃធម្មតា និងចំនួន ជាមួយការដំណើរការដំបូង និងចុងក្រោយនៃថ្ងៃ។",
    ),
    use: T("Use it to read a long schedule as a simple list of clock times.", "ប្រើដើម្បីអានកាលវិភាគវែងជាបញ្ជីម៉ោងនាឡិកាសាមញ្ញ។"),
    lim: L_CALC,
    opts: cbase(),
    s: CS("*/45 6-9 * * *", "5,35 12,18 * * *"),
    rel: [
      "cron-execution-date-calculator",
      "cron-executions-per-day-calculator",
      "cron-execution-window-calculator",
      "cron-expression-explainer",
    ],
    refs: CREFS,
    input: true,
    run: (o, text) => {
      const l = loadCron(o, text);
      const day = nextRuns(l.c, l.from, 1000, { zone: l.zone }).filter(
        (r) => r.local.slice(0, 10) === nextRuns(l.c, l.from, 1, { zone: l.zone })[0]?.local.slice(0, 10),
      );
      const times = day.map((r) => r.local.slice(11));
      return out(
        [
          `${say(["Expression", "កន្សោម"], l.lang)}: ${l.expr}`,
          `${say(["Times on the first matching day", "ម៉ោងក្នុងថ្ងៃដំបូងដែលត្រូវ"], l.lang)} (${day[0]?.local.slice(0, 10) ?? "-"}): ${times.length}`,
          times.length
            ? `${say(["First", "ដំបូង"], l.lang)}: ${times[0]}   ${say(["Last", "ចុងក្រោយ"], l.lang)}: ${times[times.length - 1]}`
            : "",
          "",
          times.join("  "),
        ].join("\n"),
        "execution-times.txt",
        { times: times.length },
      );
    },
  }),
  "cron-execution-interval-calculator": mk({
    kh: "កម្មវិធីគណនាចន្លោះដំណើរការ cron",
    ov: T(
      "Measures the time between consecutive runs: shortest, longest, average and the list of distinct gaps.",
      "វាស់ពេលវេលារវាងការដំណើរការជាប់គ្នា៖ ខ្លីបំផុត វែងបំផុត មធ្យម និងបញ្ជីចន្លោះផ្សេងៗ។",
    ),
    use: T(
      "Use it to know how long a job has to finish before the next run starts.",
      "ប្រើដើម្បីដឹងថាការងារមានពេលប៉ុន្មានដើម្បីបញ្ចប់មុនការដំណើរការបន្ទាប់ចាប់ផ្តើម។",
    ),
    lim: L_CALC,
    opts: [...cbase(), numOpt("count", 200, 2, 1000, "How many runs to measure.", "ចំនួនការដំណើរការដែលត្រូវវាស់។")],
    s: CS("*/25 * * * *", "0 9 * * 1-5"),
    rel: [
      "cron-schedule-gap-analyzer",
      "cron-minimum-execution-interval-calculator",
      "cron-maximum-execution-interval-calculator",
      "cron-average-execution-interval-calculator",
    ],
    refs: CREFS,
    input: true,
    run: (o, text) => {
      const l = loadCron(o, text);
      const rs = nextRuns(l.c, l.from, o.int("count", 200, 2, 1000), { zone: l.zone });
      if (rs.length < 2) return out(say(["Fewer than two runs.", "មានការដំណើរការតិចជាងពីរដង។"], l.lang), "interval.txt");
      const st = intervalStats(rs);
      return out(
        [
          `${say(["Expression", "កន្សោម"], l.lang)}: ${l.expr}`,
          `${say(["Runs measured", "ចំនួនការដំណើរការដែលបានវាស់"], l.lang)}: ${rs.length}`,
          `${say(["Shortest", "ខ្លីបំផុត"], l.lang)}: ${duration(st.min, l.lang)}`,
          `${say(["Longest", "វែងបំផុត"], l.lang)}: ${duration(st.max, l.lang)}`,
          `${say(["Average", "មធ្យម"], l.lang)}: ${duration(st.avg, l.lang)}`,
          "",
          ...st.distinct.map((d) => `  ${duration(d.gap, l.lang)} x ${d.times}`),
        ].join("\n"),
        "interval.txt",
        { min: st.min, max: st.max },
      );
    },
  }),
  "cron-execution-frequency-calculator": mk({
    kh: "កម្មវិធីគណនាប្រេកង់ដំណើរការ cron",
    ov: T(
      "Gives the run frequency in several units at once: per minute, hour, day, week, month and year, and as 'one run every N' for regular schedules.",
      "ផ្តល់ប្រេកង់ដំណើរការជាឯកតាច្រើនក្នុងពេលតែមួយ៖ ក្នុងមួយនាទី ម៉ោង ថ្ងៃ សប្តាហ៍ ខែ និងឆ្នាំ ហើយជា 'មួយដងរាល់ N' សម្រាប់កាលវិភាគទៀងទាត់។",
    ),
    use: T(
      "Use it to compare schedules by load, or to put a frequency figure into a runbook.",
      "ប្រើដើម្បីប្រៀបធៀបកាលវិភាគតាមបន្ទុក ឬដាក់តួលេខប្រេកង់ក្នុង runbook។",
    ),
    lim: L_CALC,
    opts: cbase(),
    s: CS("*/12 * * * *", "0 0 1,15 * *"),
    rel: [
      "cron-execution-frequency-analyzer",
      "cron-executions-per-day-calculator",
      "cron-average-execution-interval-calculator",
      "cron-execution-count-calculator",
    ],
    refs: CREFS,
    input: true,
    run: (o, text) => {
      const l = loadCron(o, text);
      const f = frequency(l.c, l.zone, l.from);
      const r = (n: number) => String(Math.round(n * 1000) / 1000);
      const rs = nextRuns(l.c, l.from, 300, { zone: l.zone });
      const st = rs.length > 1 ? intervalStats(rs) : null;
      return out(
        [
          `${say(["Expression", "កន្សោម"], l.lang)}: ${l.expr}`,
          "",
          `${say(["Per minute", "ក្នុងមួយនាទី"], l.lang)}: ${r(f.perDay / 1440)}`,
          `${say(["Per hour", "ក្នុងមួយម៉ោង"], l.lang)}:   ${r(f.perDay / 24)}`,
          `${say(["Per day", "ក្នុងមួយថ្ងៃ"], l.lang)}:    ${r(f.perDay)}`,
          `${say(["Per week", "ក្នុងមួយសប្តាហ៍"], l.lang)}:   ${r(f.perWeek)}`,
          `${say(["Per month", "ក្នុងមួយខែ"], l.lang)}:  ${r(f.perMonth)}`,
          `${say(["Per year", "ក្នុងមួយឆ្នាំ"], l.lang)}:   ${f.perYear} (${say(["exact, next 365 days", "ចំនួនពិតក្នុង 365 ថ្ងៃបន្ទាប់"], l.lang)})`,
          st
            ? `\n${say(["One run every", "មួយដងរាល់"], l.lang)} ${duration(st.avg, l.lang)} (${say(["average", "មធ្យម"], l.lang)})${st.min === st.max ? "" : `, ${say(["uneven", "មិនស្មើ"], l.lang)}`}`
            : "",
        ].join("\n"),
        "frequency.txt",
        { perYear: f.perYear },
      );
    },
  }),
  "cron-executions-per-hour-calculator": countTool(
    "cron-executions-per-hour-calculator",
    "កម្មវិធីគណនាការដំណើរការក្នុងមួយម៉ោង cron",
    "hour",
    [
      "cron-executions-per-day-calculator",
      "cron-execution-frequency-calculator",
      "cron-excessive-frequency-detector",
      "cron-schedule-capacity-calculator",
    ],
    ["*/7 * * * *", "0,20,40 9-17 * * *"],
  ),
  "cron-executions-per-day-calculator": countTool(
    "cron-executions-per-day-calculator",
    "កម្មវិធីគណនាការដំណើរការក្នុងមួយថ្ងៃ cron",
    "day",
    [
      "cron-executions-per-hour-calculator",
      "cron-executions-per-week-calculator",
      "cron-execution-frequency-calculator",
      "cron-schedule-capacity-calculator",
    ],
    ["*/15 * * * *", "0 9,17 * * 1-5"],
  ),
  "cron-executions-per-week-calculator": countTool(
    "cron-executions-per-week-calculator",
    "កម្មវិធីគណនាការដំណើរការក្នុងមួយសប្តាហ៍ cron",
    "week",
    [
      "cron-executions-per-day-calculator",
      "cron-executions-per-month-calculator",
      "cron-execution-frequency-calculator",
      "cron-execution-count-calculator",
    ],
    ["0 9 * * 1-5", "30 6 * * 0,3"],
  ),
  "cron-executions-per-month-calculator": countTool(
    "cron-executions-per-month-calculator",
    "កម្មវិធីគណនាការដំណើរការក្នុងមួយខែ cron",
    "month",
    [
      "cron-executions-per-week-calculator",
      "cron-executions-per-year-calculator",
      "cron-execution-frequency-calculator",
      "cron-execution-count-calculator",
    ],
    ["0 0 * * *", "0 0 31 * *"],
  ),
  "cron-executions-per-year-calculator": countTool(
    "cron-executions-per-year-calculator",
    "កម្មវិធីគណនាការដំណើរការក្នុងមួយឆ្នាំ cron",
    "year",
    [
      "cron-executions-per-month-calculator",
      "cron-execution-count-calculator",
      "cron-execution-frequency-calculator",
      "cron-schedule-capacity-calculator",
    ],
    ["0 0 * * *", "0 0 29 2 *"],
  ),
  ...calculatorMoreTools,
};
void boolOpt;
void parseWhen;
void now;
void DIALECT_NAMES;
