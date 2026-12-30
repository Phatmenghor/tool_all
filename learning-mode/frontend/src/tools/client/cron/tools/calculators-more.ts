/* Cron execution calculators (part 2): counts, time until and since, interval extremes, windows, missed runs, capacity, runtime overlap and resource estimates. */
import { T, mk } from "../core/a-kit";
import { countRuns, nextRuns, prevRuns, runsBetween } from "../core/cron-next";
import {
  duration,
  explainText,
  fmtInstant,
  fmtRun,
  intervalStats,
  langOf,
  loadCron,
  numOpt,
  readWhen,
  say,
  toOpt,
} from "../core/cron-common";
import { out, type CronTool } from "../core/spec";
import { CREFS, CS, L_CALC, cbase } from "../core/a-calc";

const COUNT_CAP = 1_000_000;
void COUNT_CAP;

function extreme(slug: string, kh: string, kind: "min" | "avg" | "max", rel: string[], samples: [string, string]): CronTool {
  const en = { min: "shortest", avg: "average", max: "longest" }[kind];
  const khw = { min: "ខ្លីបំផុត", avg: "មធ្យម", max: "វែងបំផុត" }[kind];
  return mk({
    kh,
    ov: T(
      `Finds the ${en} time between two consecutive runs of a schedule, measured over the next runs.`,
      `រកពេលវេលា${khw}រវាងការដំណើរការជាប់គ្នាពីរនៃកាលវិភាគ ដែលវាស់លើការដំណើរការបន្ទាប់។`,
    ),
    use: T(
      kind === "min"
        ? "Use it to set a job timeout or lock so that a run always finishes before the next one starts."
        : kind === "max"
          ? "Use it to see the longest silent period, for example for a heartbeat or alert threshold."
          : "Use it to size capacity from the typical spacing of runs.",
      kind === "min"
        ? "ប្រើដើម្បីកំណត់ timeout ឬ lock ដើម្បីឱ្យការដំណើរការបញ្ចប់មុនការបន្ទាប់ចាប់ផ្តើម។"
        : kind === "max"
          ? "ប្រើដើម្បីមើលរយៈពេលស្ងាត់វែងបំផុត ឧទាហរណ៍សម្រាប់ heartbeat ឬកម្រិតជូនដំណឹង។"
          : "ប្រើដើម្បីកំណត់ទំហំសមត្ថភាពពីចន្លោះធម្មតានៃការដំណើរការ។",
    ),
    lim: T(
      `${L_CALC[0]} Measured over the next 1000 runs; a rare longer gap later (a leap day, a year) may be missed.`,
      `${L_CALC[1]} វាស់លើ 1000 ការដំណើរការបន្ទាប់ ចន្លោះវែងកម្រក្រោយមក (ថ្ងៃបង្គ្រប់ ឆ្នាំ) អាចខកខាន។`,
    ),
    opts: cbase(),
    s: CS(samples[0], samples[1]),
    rel,
    refs: CREFS,
    input: true,
    run: (o, text) => {
      const l = loadCron(o, text);
      const rs = nextRuns(l.c, l.from, 1000, { zone: l.zone });
      const expression = `${say(["Expression", "កន្សោម"], l.lang)}: ${l.expr}`;
      if (rs.length < 2)
        return out(
          `${expression}\n${say(["Fewer than two runs: no interval.", "ការដំណើរការតិចជាងពីរ គ្មានចន្លោះ។"], l.lang)}`,
          `${kind}-interval.txt`,
        );
      const st = intervalStats(rs);
      const v = { min: st.min, avg: st.avg, max: st.max }[kind];
      return out(
        [
          expression,
          `${say([`${en[0].toUpperCase()}${en.slice(1)} interval`, `ចន្លោះ${khw}`], l.lang)}: ${duration(v, l.lang)}  (${Math.round(v / 1000)} s)`,
          `(${rs.length} ${say(["runs measured", "ការដំណើរការបានវាស់"], l.lang)})`,
        ].join("\n"),
        `${kind}-interval.txt`,
        { ms: Math.round(v) },
      );
    },
  });
}

export const calculatorMoreTools: Record<string, CronTool> = {
  "cron-execution-count-calculator": mk({
    kh: "កម្មវិធីរាប់ការដំណើរការ cron",
    ov: T(
      "Counts exactly how many times a schedule runs between two dates, even for millions of runs, without listing them.",
      "រាប់ចំនួនដងដែលកាលវិភាគដំណើរការរវាងកាលបរិច្ឆេទពីរយ៉ាងត្រឹមត្រូវ សូម្បីរាប់លានដង ដោយមិនចាំបាច់រាយ។",
    ),
    use: T(
      "Use it for quotas and billing: how many invocations will a cloud schedule cause in a month or a year?",
      "ប្រើសម្រាប់កូតា និងវិក្កយបត្រ៖ តើកាលវិភាគ cloud នឹងបង្កើត invocation ប៉ុន្មានក្នុងមួយខែ ឬឆ្នាំ?",
    ),
    lim: L_CALC,
    opts: [...cbase(), toOpt],
    s: CS("*/5 * * * *", "0 9 * * 1-5", { to: "2027-01-15 12:00" }),
    rel: [
      "cron-executions-per-year-calculator",
      "cron-execution-date-calculator",
      "cron-schedule-duration-calculator",
      "cron-resource-usage-estimator",
    ],
    refs: CREFS,
    input: true,
    run: (o, text) => {
      const l = loadCron(o, text);
      const to = readWhen(o, "to", l.zone, l.from + 365.2425 * 86_400_000);
      const n = countRuns(l.c, l.from, to, { zone: l.zone });
      return out(
        [
          `${say(["Expression", "កន្សោម"], l.lang)}: ${l.expr}`,
          `${say(["From", "ចាប់ពី"], l.lang)}: ${fmtInstant(l.from, l.zone)}`,
          `${say(["To", "ដល់"], l.lang)}:   ${fmtInstant(to, l.zone)}`,
          "",
          `${say(["Runs in this window", "ការដំណើរការក្នុងចន្លោះនេះ"], l.lang)}: ${n}`,
        ].join("\n"),
        "execution-count.txt",
        { count: n },
      );
    },
  }),
  "cron-time-until-next-execution": mk({
    kh: "កម្មវិធីគណនាពេលរហូតដល់ការដំណើរការបន្ទាប់ cron",
    ov: T(
      "Shows how long it is from a reference time until the next run, in days, hours, minutes and seconds.",
      "បង្ហាញពេលវេលាពីម៉ោងយោងរហូតដល់ការដំណើរការបន្ទាប់ ជាថ្ងៃ ម៉ោង នាទី និងវិនាទី។",
    ),
    use: T(
      "Use it for countdowns and for deciding whether you can deploy before the next run.",
      "ប្រើសម្រាប់ការរាប់ថយក្រោយ និងសម្រេចថាអ្នកអាចដាក់ពង្រាយមុនការដំណើរការបន្ទាប់បានឬអត់។",
    ),
    lim: L_CALC,
    opts: cbase(),
    s: CS("0 3 * * *", "0 0 1 1 *"),
    rel: [
      "cron-next-execution-calculator",
      "cron-time-since-last-scheduled-execution",
      "cron-previous-execution-calculator",
      "cron-execution-window-calculator",
    ],
    refs: CREFS,
    input: true,
    run: (o, text) => {
      const l = loadCron(o, text);
      const r = nextRuns(l.c, l.from, 1, { zone: l.zone })[0];
      if (!r) return out(say(["No run in the next 100 years.", "គ្មានការដំណើរការក្នុង 100 ឆ្នាំខាងមុខ។"], l.lang), "time-until.txt");
      return out(
        [
          `Expression: ${l.expr}`,
          `Now: ${fmtInstant(l.from, l.zone)}`,
          `Next: ${fmtRun(r, l.lang)}`,
          "",
          `${say(["Time until next run", "ពេលរហូតដល់ការដំណើរការបន្ទាប់"], l.lang)}: ${duration(r.utc - l.from, l.lang)}`,
        ].join("\n"),
        "time-until.txt",
        { ms: r.utc - l.from },
      );
    },
  }),
  "cron-time-since-last-scheduled-execution": mk({
    kh: "កម្មវិធីគណនាពេលចាប់តាំងពីការដំណើរការចុងក្រោយ cron",
    ov: T(
      "Shows how long ago the schedule last fired before a reference time, and whether that is more than one normal interval ago.",
      "បង្ហាញថាកាលវិភាគដំណើរការចុងក្រោយប៉ុន្មានមុនម៉ោងយោង និងថាតើលើសពីចន្លោះធម្មតាមួយឬអត់។",
    ),
    use: T(
      "Use it in monitoring: if your job's last success is older than this, a run was missed.",
      "ប្រើក្នុងការត្រួតពិនិត្យ៖ បើជោគជ័យចុងក្រោយរបស់ការងារចាស់ជាងនេះ មានការដំណើរការមួយបានខកខាន។",
    ),
    lim: L_CALC,
    opts: cbase(),
    s: CS("*/30 * * * *", "0 0 * * 0"),
    rel: [
      "cron-previous-execution-calculator",
      "cron-time-until-next-execution",
      "cron-missed-schedule-calculator",
      "cron-execution-interval-calculator",
    ],
    refs: CREFS,
    input: true,
    run: (o, text) => {
      const l = loadCron(o, text);
      const r = prevRuns(l.c, l.from, 2, { zone: l.zone });
      if (!r[0]) return out(say(["No earlier run found.", "រកមិនឃើញការដំណើរការមុនទេ។"], l.lang), "time-since.txt");
      const gap = r[1] ? r[0].utc - r[1].utc : 0;
      return out(
        [
          `Expression: ${l.expr}`,
          `Now: ${fmtInstant(l.from, l.zone)}`,
          `Last: ${fmtRun(r[0], l.lang)}`,
          "",
          `${say(["Time since last run", "ពេលចាប់តាំងពីការដំណើរការចុងក្រោយ"], l.lang)}: ${duration(l.from - r[0].utc, l.lang)}`,
          gap ? `${say(["Interval before it", "ចន្លោះមុននោះ"], l.lang)}: ${duration(gap, l.lang)}` : "",
        ].join("\n"),
        "time-since.txt",
        { ms: l.from - r[0].utc },
      );
    },
  }),
  "cron-average-execution-interval-calculator": extreme(
    "cron-average-execution-interval-calculator",
    "កម្មវិធីគណនាចន្លោះដំណើរការមធ្យម cron",
    "avg",
    [
      "cron-minimum-execution-interval-calculator",
      "cron-maximum-execution-interval-calculator",
      "cron-execution-interval-calculator",
      "cron-execution-frequency-calculator",
    ],
    ["*/20 * * * *", "0 9 * * 1-5"],
  ),
  "cron-minimum-execution-interval-calculator": extreme(
    "cron-minimum-execution-interval-calculator",
    "កម្មវិធីគណនាចន្លោះដំណើរការខ្លីបំផុត cron",
    "min",
    [
      "cron-maximum-execution-interval-calculator",
      "cron-average-execution-interval-calculator",
      "cron-job-runtime-overlap-calculator",
      "cron-schedule-gap-analyzer",
    ],
    ["0,5,30 * * * *", "0 9 * * 1-5"],
  ),
  "cron-maximum-execution-interval-calculator": extreme(
    "cron-maximum-execution-interval-calculator",
    "កម្មវិធីគណនាចន្លោះដំណើរការវែងបំផុត cron",
    "max",
    [
      "cron-minimum-execution-interval-calculator",
      "cron-average-execution-interval-calculator",
      "cron-schedule-gap-analyzer",
      "cron-missed-schedule-calculator",
    ],
    ["0,5,30 * * * *", "0 9 * * 1-5"],
  ),
  "cron-execution-window-calculator": mk({
    kh: "កម្មវិធីគណនាបង្អួចដំណើរការ cron",
    ov: T(
      "Lists every run inside a time window (for example a maintenance window or a business day) and tells you the first, the last and how many.",
      "រាយការដំណើរការទាំងអស់ក្នុងបង្អួចពេលវេលា (ឧទាហរណ៍បង្អួចថែទាំ ឬថ្ងៃធ្វើការ) ហើយប្រាប់ដំបូង ចុងក្រោយ និងចំនួន។",
    ),
    use: T(
      "Use it to check which jobs fire during a change freeze or a deployment window.",
      "ប្រើដើម្បីពិនិត្យថាការងារណាដំណើរការក្នុងអំឡុងបង្កើតការបង្កក ឬបង្អួចដាក់ពង្រាយ។",
    ),
    lim: L_CALC,
    opts: [...cbase(), toOpt],
    s: CS("*/10 * * * *", "0 * * * *", { from: "2026-01-16 01:00", to: "2026-01-16 03:00" }),
    rel: [
      "cron-execution-date-calculator",
      "cron-schedule-coverage-analyzer",
      "cron-time-until-next-execution",
      "cron-overlapping-schedule-detector",
    ],
    refs: CREFS,
    input: true,
    run: (o, text) => {
      const l = loadCron(o, text);
      const to = readWhen(o, "to", l.zone, l.from + 86_400_000);
      if (to <= l.from) return out(say(["The end must be after the start.", "ចុងត្រូវនៅក្រោយការចាប់ផ្តើម។"], l.lang), "window.txt");
      const { runs, truncated } = runsBetween(l.c, l.from, to, 1000, { zone: l.zone });
      return out(
        [
          `${say(["Expression", "កន្សោម"], l.lang)}: ${l.expr}`,
          `${say(["Window", "ចន្លោះពេល"], l.lang)}: ${fmtInstant(l.from, l.zone).split("  ")[0]} -> ${fmtInstant(to, l.zone).split("  ")[0]} (${duration(to - l.from, l.lang)})`,
          `${say(["Runs in the window", "ការដំណើរការក្នុងបង្អួច"], l.lang)}: ${runs.length}${truncated ? "+" : ""}`,
          runs.length
            ? `${say(["First", "ដំបូង"], l.lang)}: ${fmtRun(runs[0], l.lang, false)}\n${say(["Last", "ចុងក្រោយ"], l.lang)}:  ${fmtRun(runs[runs.length - 1], l.lang, false)}`
            : say(["No run in this window.", "គ្មានការដំណើរការក្នុងបង្អួចនេះ។"], l.lang),
        ].join("\n"),
        "window.txt",
        { runs: runs.length },
      );
    },
  }),
  "cron-schedule-duration-calculator": mk({
    kh: "កម្មវិធីគណនារយៈពេលកាលវិភាគ cron",
    ov: T(
      "Computes how long a schedule takes to reach a number of runs, or how long it lasts from its first to its last run in a range, such as 'the 1000th run happens on ...'.",
      "គណនាថាកាលវិភាគប្រើពេលប៉ុន្មានដើម្បីដល់ចំនួនការដំណើរការមួយ ឬរយៈពេលពីការដំណើរការដំបូងដល់ចុងក្រោយក្នុងចន្លោះ ដូចជា 'ការដំណើរការទី 1000 កើតឡើងនៅ ...'។",
    ),
    use: T(
      "Use it to find when a counter, a retention limit or a quota of N runs will be reached.",
      "ប្រើដើម្បីរកថាពេលណាប្រើ counter ដែនកំណត់រក្សាទុក ឬកូតា N ការដំណើរការ នឹងដល់។",
    ),
    lim: L_CALC,
    opts: [...cbase(), numOpt("runs", 100, 1, 1000, "Number of runs to count to.", "ចំនួនការដំណើរការដែលត្រូវរាប់ដល់។")],
    s: CS("0 */6 * * *", "0 9 * * 1-5", { runs: 250 }),
    rel: [
      "cron-execution-count-calculator",
      "cron-next-n-executions-calculator",
      "cron-execution-window-calculator",
      "cron-resource-usage-estimator",
    ],
    refs: CREFS,
    input: true,
    run: (o, text) => {
      const l = loadCron(o, text);
      const n = o.int("runs", 100, 1, 1000);
      const rs = nextRuns(l.c, l.from, n, { zone: l.zone });
      const last = rs[rs.length - 1];
      return out(
        [
          `Expression: ${l.expr}`,
          `From: ${fmtInstant(l.from, l.zone)}`,
          "",
          rs.length < n
            ? say([`Only ${rs.length} runs exist within 100 years.`, `មានតែ ${rs.length} ការដំណើរការក្នុង 100 ឆ្នាំ។`], l.lang)
            : `${say([`Run number ${n}`, `ការដំណើរការទី ${n}`], l.lang)}: ${fmtRun(last, l.lang)}`,
          last ? `${say(["Duration", "រយៈពេល"], l.lang)}: ${duration(last.utc - l.from, l.lang)}` : "",
        ].join("\n"),
        "schedule-duration.txt",
        { runs: rs.length },
      );
    },
  }),
  "cron-missed-schedule-calculator": mk({
    kh: "កម្មវិធីគណនាកាលវិភាគដែលខកខាន cron",
    ov: T(
      "Counts the scheduled runs missed between the time a job last ran (or a downtime started) and now, lists them, and applies the Kubernetes rule that stops a CronJob after more than 100 missed runs.",
      "រាប់ការដំណើរការតាមកាលវិភាគដែលខកខានរវាងពេលការងារដំណើរការចុងក្រោយ (ឬការផ្អាកចាប់ផ្តើម) និងឥឡូវ រាយវា និងអនុវត្តច្បាប់ Kubernetes ដែលបញ្ឈប់ CronJob បន្ទាប់ពីខកខានលើស 100 ដង។",
    ),
    use: T(
      "Use it after an outage to find which runs you need to replay by hand.",
      "ប្រើបន្ទាប់ពីការដាច់ដើម្បីរកការដំណើរការណាដែលអ្នកត្រូវដំណើរការឡើងវិញដោយដៃ។",
    ),
    lim: T(
      `${L_CALC[0]} Plain cron never catches up: missed runs are lost. Kubernetes counts missed runs since the last schedule time and stops above 100 (docs), unless startingDeadlineSeconds is set; this tool applies the 100 rule only when the "k8s" dialect is chosen.`,
      `${L_CALC[1]} cron ធម្មតាមិនដែលសង្គ្រោះទេ ការដំណើរការដែលខកខានបាត់បង់។ Kubernetes រាប់ការខកខានចាប់ពីពេលកាលវិភាគចុងក្រោយ ហើយឈប់ពេលលើស 100 (ឯកសារ) លើកលែងតែកំណត់ startingDeadlineSeconds ឧបករណ៍នេះអនុវត្តច្បាប់ 100 តែពេលជ្រើសគ្រាមភាសា "k8s"។`,
    ),
    opts: [
      ...cbase(),
      {
        ...toOpt,
        name: "lastRun",
        desc: [
          "Time of the last successful run (or when the downtime started). Same formats as the reference time.",
          "ពេលនៃការដំណើរការជោគជ័យចុងក្រោយ (ឬពេលការផ្អាកចាប់ផ្តើម)។ ទម្រង់ដូចពេលយោង។",
        ],
      },
    ],
    s: CS("*/15 * * * *", "* * * * *", { lastRun: "2026-01-15 09:00", dialect: "k8s" }),
    rel: [
      "cron-time-since-last-scheduled-execution",
      "cron-previous-n-executions-calculator",
      "kubernetes-cronjob-expression-generator",
      "cron-execution-count-calculator",
    ],
    refs: [...CREFS, "k8s-cronjob"],
    input: true,
    run: (o, text) => {
      const l = loadCron(o, text);
      const last = readWhen(o, "lastRun", l.zone, l.from - 3_600_000);
      if (last >= l.from)
        return out(say(["The last run must be before the reference time.", "ការដំណើរការចុងក្រោយត្រូវនៅមុនម៉ោងយោង។"], l.lang), "missed.txt");
      const { runs, truncated } = runsBetween(l.c, last + 1, l.from + 1, 1000, { zone: l.zone });
      const k8s = l.dialect === "k8s";
      const res = [
        `Expression: ${l.expr}`,
        `Last run: ${fmtInstant(last, l.zone)}`,
        `Now:      ${fmtInstant(l.from, l.zone)}`,
        "",
        `${say(["Missed scheduled runs", "ការដំណើរការដែលខកខាន"], l.lang)}: ${runs.length}${truncated ? "+" : ""}`,
      ];
      if (k8s && (runs.length > 100 || truncated))
        res.push(
          "",
          say(
            [
              "Kubernetes: more than 100 runs were missed, so the CronJob controller would NOT start the job and logs 'too many missed start times'. Set startingDeadlineSeconds or fix the downtime.",
              "Kubernetes៖ ខកខានលើស 100 ដង ដូច្នេះ CronJob controller នឹងមិនចាប់ផ្តើមការងារ ហើយកត់ត្រា 'too many missed start times'។ កំណត់ startingDeadlineSeconds ឬដោះស្រាយការផ្អាក។",
            ],
            l.lang,
          ),
        );
      else if (k8s)
        res.push(
          "",
          say(
            [
              "Kubernetes would start at most one job for the most recent missed time (subject to concurrencyPolicy and startingDeadlineSeconds); older misses are dropped.",
              "Kubernetes នឹងចាប់ផ្តើមការងារមួយយ៉ាងច្រើនសម្រាប់ពេលខកខានថ្មីបំផុត (តាម concurrencyPolicy និង startingDeadlineSeconds) ហើយការខកខានចាស់ត្រូវបោះបង់។",
            ],
            l.lang,
          ),
        );
      else
        res.push(
          "",
          say(
            [
              "Plain cron does not catch up: these runs are lost unless you replay them.",
              "cron ធម្មតាមិនសង្គ្រោះទេ ការដំណើរការទាំងនេះបាត់បង់ លើកលែងតែអ្នកដំណើរការឡើងវិញ។",
            ],
            l.lang,
          ),
        );
      if (runs.length)
        res.push("", ...runs.slice(0, 50).map((r) => `  ${r.local} ${r.offset}`), runs.length > 50 ? `  ... ${runs.length - 50} more` : "");
      return out(res.join("\n"), "missed.txt", { missed: runs.length });
    },
  }),
  "cron-schedule-capacity-calculator": mk({
    kh: "កម្មវិធីគណនាសមត្ថភាពកាលវិភាគ cron",
    ov: T(
      "Estimates the load of several schedules together: the busiest minute and hour, the peak number of jobs starting at the same minute, and the average per hour.",
      "ប៉ាន់ស្មានបន្ទុកនៃកាលវិភាគច្រើនរួមគ្នា៖ នាទី និងម៉ោងកកស្ទះបំផុត ចំនួនការងារខ្ពស់បំផុតដែលចាប់ផ្តើមនាទីតែមួយ និងមធ្យមក្នុងមួយម៉ោង។",
    ),
    use: T(
      "Use it to see whether many jobs pile up on the hour (0 * * * *) and need to be spread.",
      "ប្រើដើម្បីមើលថាតើការងារច្រើនបូកគ្នាត្រង់ម៉ោងពេញ (0 * * * *) ហើយត្រូវបែងចែកឬអត់។",
    ),
    lim: T(
      `${L_CALC[0]} Analyses the next 7 days. Run time of each job is not considered: see the runtime overlap calculator.`,
      `${L_CALC[1]} វិភាគ 7 ថ្ងៃខាងមុខ។ រយៈពេលដំណើរការនៃការងារនីមួយៗមិនត្រូវគិតទេ សូមមើលឧបករណ៍គណនាការត្រួតគ្នារយៈពេលដំណើរការ។`,
    ),
    opts: [...cbase()],
    s: [
      { input: "0 * * * *\n*/15 * * * *\n0 0 * * *", from: "2026-01-15 12:00" },
      { input: "0 2 * * *\n0 2 * * *\n30 2 * * *\n0 3 * * 1", from: "2026-01-15 12:00" },
    ],
    rel: [
      "cron-overlapping-schedule-detector",
      "cron-job-runtime-overlap-calculator",
      "cron-executions-per-day-calculator",
      "cron-resource-usage-estimator",
    ],
    refs: CREFS,
    input: true,
    run: (o, text) => {
      const l0 = { lang: langOf(o) };
      const lines = text
        .split(/\r?\n/)
        .map((x) => x.trim())
        .filter((x) => x && !x.startsWith("#"));
      if (!lines.length) return out(say(["Enter schedules, one per line.", "បញ្ចូលកាលវិភាគ មួយបន្ទាត់មួយ។"], l0.lang), "capacity.txt");
      const first = loadCron(o, lines[0]);
      const L = (e: string, k: string) => say([e, k], first.lang);
      const perMinute = new Map<number, number>();
      const perHour = new Map<number, number>();
      let total = 0;
      for (const ln of lines.slice(0, 200)) {
        const l = loadCron(o, ln);
        const { runs } = runsBetween(l.c, first.from, first.from + 7 * 86_400_000, 1000, { zone: l.zone });
        for (const r of runs) {
          total += 1;
          const m = Math.floor(r.utc / 60_000);
          perMinute.set(m, (perMinute.get(m) ?? 0) + 1);
          const h = Math.floor(r.utc / 3_600_000);
          perHour.set(h, (perHour.get(h) ?? 0) + 1);
        }
      }
      const topM = [...perMinute].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
      const topH = [...perHour].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
      return out(
        [
          `${lines.length} ${L("schedules, 7 days from", "កាលវិភាគ 7 ថ្ងៃចាប់ពី")} ${fmtInstant(first.from, first.zone).split("  ")[0]}`,
          `${L("Total runs counted", "ការដំណើរការសរុបដែលបានរាប់")}: ${total} (${L("each schedule capped at 1000", "កាលវិភាគនីមួយៗកំណត់ត្រឹម 1000")})`,
          `${L("Average per hour", "មធ្យមក្នុងមួយម៉ោង")}: ${Math.round((total / 168) * 100) / 100}`,
          topM
            ? `${L("Busiest minute", "នាទីកកស្ទះបំផុត")}: ${new Date(topM[0] * 60_000).toISOString().slice(0, 16).replace("T", " ")}Z ${L("with", "ជាមួយ")} ${topM[1]} ${L("jobs starting", "ការងារចាប់ផ្តើម")}`
            : "",
          topH
            ? `${L("Busiest hour", "ម៉ោងកកស្ទះបំផុត")}: ${new Date(topH[0] * 3_600_000).toISOString().slice(0, 13).replace("T", " ")}:00Z ${L("with", "ជាមួយ")} ${topH[1]} ${L("runs", "ការដំណើរការ")}`
            : "",
        ].join("\n"),
        "capacity.txt",
        { total },
      );
    },
  }),
  "cron-job-runtime-overlap-calculator": mk({
    kh: "កម្មវិធីគណនាការត្រួតគ្នារយៈពេលដំណើរការការងារ cron",
    ov: T(
      "Given how long a job runs, shows whether the next run starts before the previous one has finished, how many runs overlap and the longest chain of overlapping runs.",
      "ពេលដឹងរយៈពេលដំណើរការការងារ បង្ហាញថាតើការដំណើរការបន្ទាប់ចាប់ផ្តើមមុនការមុនបញ្ចប់ឬអត់ ចំនួនដែលត្រួតគ្នា និងខ្សែសង្វាក់ត្រួតគ្នាវែងបំផុត។",
    ),
    use: T(
      "Use it to decide whether you need a lock, flock or concurrencyPolicy: Forbid for a job.",
      "ប្រើដើម្បីសម្រេចថាតើអ្នកត្រូវការ lock, flock ឬ concurrencyPolicy: Forbid សម្រាប់ការងារឬអត់។",
    ),
    lim: T(
      `${L_CALC[0]} The run time you enter is assumed constant; real jobs vary, so test with your longest observed run.`,
      `${L_CALC[1]} រយៈពេលដំណើរការដែលអ្នកបញ្ចូលត្រូវសន្មតថាថេរ ការងារពិតប្រែប្រួល ដូច្នេះសាកល្បងជាមួយរយៈពេលវែងបំផុតដែលបានសង្កេត។`,
    ),
    opts: [
      ...cbase(),
      numOpt(
        "runtimeMinutes",
        10,
        0,
        100_000,
        "How long one run takes, in minutes (decimals allowed).",
        "រយៈពេលដែលការដំណើរការមួយប្រើ ជានាទី (អាចមានទសភាគ)។",
      ),
    ],
    s: CS("*/5 * * * *", "0 * * * *", { runtimeMinutes: 7 }),
    rel: [
      "cron-minimum-execution-interval-calculator",
      "cron-schedule-capacity-calculator",
      "cron-overlapping-schedule-detector",
      "cron-resource-usage-estimator",
    ],
    refs: CREFS,
    input: true,
    run: (o, text) => {
      const l = loadCron(o, text);
      const rt = o.num("runtimeMinutes", 10, 0, 100_000) * 60_000;
      const rs = nextRuns(l.c, l.from, 500, { zone: l.zone });
      let over = 0;
      let chain = 1;
      let best = rs.length ? 1 : 0;
      let worst = Infinity;
      for (let i = 1; i < rs.length; i += 1) {
        const gap = rs[i].utc - rs[i - 1].utc;
        worst = Math.min(worst, gap);
        if (gap < rt) {
          over += 1;
          chain += 1;
        } else chain = 1;
        best = Math.max(best, chain);
      }
      const conc = rs.length > 1 && Number.isFinite(worst) ? Math.ceil(rt / Math.max(1, worst)) : 1;
      return out(
        [
          `${say(["Expression", "កន្សោម"], l.lang)}: ${l.expr}`,
          `${say(["Run time", "រយៈពេលដំណើរការ"], l.lang)}: ${duration(rt, l.lang)}   ${say(["Shortest gap", "ចន្លោះខ្លីបំផុត"], l.lang)}: ${Number.isFinite(worst) ? duration(worst, l.lang) : "-"}`,
          "",
          `${say(["Runs that start before the previous one ends", "ការដំណើរការដែលចាប់ផ្តើមមុនការមុនបញ្ចប់"], l.lang)}: ${over} / ${Math.max(0, rs.length - 1)}`,
          `${say(["Longest overlapping chain", "ខ្សែសង្វាក់ត្រួតគ្នាវែងបំផុត"], l.lang)}: ${best}`,
          `${say(["Up to this many instances at once", "ច្រើនបំផុតដែលដំណើរការព្រមគ្នា"], l.lang)}: ${conc}`,
          "",
          over
            ? say(
                [
                  "Overlap: add a lock (flock), concurrencyPolicy: Forbid, or a longer interval.",
                  "ត្រួតគ្នា៖ បន្ថែម lock (flock) concurrencyPolicy: Forbid ឬចន្លោះវែងជាង។",
                ],
                l.lang,
              )
            : say(["No overlap: each run ends before the next starts.", "គ្មានការត្រួតគ្នា៖ ការដំណើរការនីមួយៗបញ្ចប់មុនបន្ទាប់ចាប់ផ្តើម។"], l.lang),
        ].join("\n"),
        "runtime-overlap.txt",
        { overlaps: over },
      );
    },
  }),
  "cron-resource-usage-estimator": mk({
    kh: "កម្មវិធីប៉ាន់ស្មានការប្រើប្រាស់ធនធាន cron",
    ov: T(
      "Estimates the total compute time and cost of a schedule per day, month and year from the run time, memory and an hourly price you enter.",
      "ប៉ាន់ស្មានពេលគណនាសរុប និងថ្លៃដើមនៃកាលវិភាគក្នុងមួយថ្ងៃ ខែ និងឆ្នាំ ពីរយៈពេលដំណើរការ ចំណាំ និងតម្លៃក្នុងមួយម៉ោងដែលអ្នកបញ្ចូល។",
    ),
    use: T(
      "Use it to budget a frequent scheduled function or container before turning it on.",
      "ប្រើដើម្បីរៀបចំថវិកាសម្រាប់មុខងារ ឬ container តាមកាលវិភាគញឹកញាប់មុនបើកវា។",
    ),
    lim: T(
      `${L_CALC[0]} Cost is runs x run time x the price you enter; it ignores free tiers, rounding up of billed time and network or storage costs.`,
      `${L_CALC[1]} ថ្លៃដើម = ការដំណើរការ x រយៈពេល x តម្លៃដែលអ្នកបញ្ចូល វាមិនគិតកម្រិតឥតគិតថ្លៃ ការបង្គត់ឡើងនៃពេលវេលាគិតលុយ ឬថ្លៃបណ្តាញ និងផ្ទុកទេ។`,
    ),
    opts: [
      ...cbase(),
      numOpt("runtimeSeconds", 30, 0, 1_000_000, "Seconds one run takes.", "វិនាទីដែលការដំណើរការមួយប្រើ។"),
      numOpt("memoryMb", 512, 0, 1_000_000, "Memory per run in MB (used for GB-seconds).", "ចំណាំក្នុងមួយការដំណើរការជា MB (ប្រើសម្រាប់ GB-វិនាទី)។"),
      numOpt("pricePerHour", 0.05, 0, 100_000, "Price of one compute hour in your currency.", "តម្លៃនៃម៉ោងគណនាមួយក្នុងរូបិយប័ណ្ណរបស់អ្នក។"),
    ],
    s: CS("*/10 * * * *", "0 2 * * *", { runtimeSeconds: 120, memoryMb: 1024, pricePerHour: 0.1 }),
    rel: [
      "cron-execution-count-calculator",
      "cron-executions-per-year-calculator",
      "cron-schedule-capacity-calculator",
      "cron-job-runtime-overlap-calculator",
    ],
    refs: CREFS,
    input: true,
    run: (o, text) => {
      const l = loadCron(o, text);
      const year = 365.2425 * 86_400_000;
      const n = countRuns(l.c, l.from, l.from + year, { zone: l.zone });
      const sec = o.num("runtimeSeconds", 30, 0, 1_000_000);
      const mem = o.num("memoryMb", 512, 0, 1_000_000);
      const price = o.num("pricePerHour", 0.05, 0, 100_000);
      const hours = (n * sec) / 3600;
      const gbs = n * sec * (mem / 1024);
      const f = (x: number) => (Math.round(x * 100) / 100).toLocaleString("en-US");
      const L = (e: string, k: string) => say([e, k], l.lang);
      const u = { h: L("h", "ម៉ោង"), d: L("day", "ថ្ងៃ"), m: L("month", "ខែ") };
      return out(
        [
          `${L("Expression", "កន្សោម")}: ${l.expr}  (${explainText(l.c, l.lang)})`,
          `${L("Runs per year", "ការដំណើរការក្នុងមួយឆ្នាំ")}: ${n}`,
          "",
          `${L("Compute time per year", "ពេលគណនាក្នុងមួយឆ្នាំ")}: ${f(hours)} ${u.h}  (${f(hours / 365.2425)} ${u.h}/${u.d}, ${f(hours / 12)} ${u.h}/${u.m})`,
          `${L("GB-seconds per year", "GB-វិនាទីក្នុងមួយឆ្នាំ")}: ${f(gbs)}`,
          `${L("Cost per year", "ថ្លៃដើមក្នុងមួយឆ្នាំ")}: ${f(hours * price)}  (${f((hours * price) / 12)} ${L("per month", "ក្នុងមួយខែ")}, ${f((hours * price) / 365.2425)} ${L("per day", "ក្នុងមួយថ្ងៃ")})`,
          "",
          L("Estimate only: no free tier, rounding or other charges.", "គ្រាន់តែជាការប៉ាន់ស្មាន៖ មិនគិតកម្រិតឥតគិតថ្លៃ ការបង្គត់ ឬថ្លៃផ្សេងទេ។"),
        ].join("\n"),
        "resource-usage.txt",
        { runs: n },
      );
    },
  }),
};
void prevRuns;
void numOpt;
