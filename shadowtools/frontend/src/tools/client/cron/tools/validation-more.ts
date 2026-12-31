/* Cron validation tools (part 2): schedule analysers (impossible, duplicate, overlapping, frequency, gaps, coverage, day rules) and the bulk validator. */
import { T, mk, FROM } from "../core/a-kit";
import { frequency, lint, sameSchedule } from "../core/a-analyze";
import { verdictOf } from "../core/a-valid";
import { DIALECTS, DIALECT_IDS, DIALECT_NAMES } from "../core/cron-dialects";
import { canonical } from "../core/cron-format";
import { nextRuns } from "../core/cron-next";
import type { Cron } from "../core/cron-parse";
import {
  boolOpt,
  dialectOpt,
  duration,
  errorsOf,
  exprLines,
  exprOpt,
  explainText,
  fromOpt,
  intervalStats,
  issueText,
  langOf,
  langOpt,
  linesOpt,
  loadCron,
  numOpt,
  parseLine,
  readWhen,
  readZone,
  runList,
  say,
  seedOpt,
  tzOpt,
} from "../core/cron-common";
import { now } from "../core/clock";
import { out, type CronOption, type CronTool } from "../core/spec";

const L = T(
  "Analyses the schedule by simulating its real run times in the chosen time zone (up to 100 years ahead, at most 1000 runs per check). It works on the text only and does not know your platform's own limits or catch-up behaviour.",
  "វិភាគកាលវិភាគដោយក្លែងធ្វើម៉ោងដំណើរការពិតក្នុងតំបន់ម៉ោងដែលបានជ្រើស (រហូតដល់ 100 ឆ្នាំខាងមុខ អតិបរមា 1000 ការដំណើរការក្នុងមួយការត្រួតពិនិត្យ)។ វាធ្វើការលើអត្ថបទប៉ុណ្ណោះ ហើយមិនស្គាល់ដែនកំណត់ ឬអាកប្បកិរិយាសង្គ្រោះរបស់វេទិកាអ្នកទេ។",
);
const REFS = ["man-crontab-5", "quartz-crontrigger", "spring-cronexpression"];
const base = (): CronOption[] => [exprOpt(), dialectOpt(), tzOpt(), fromOpt, seedOpt, langOpt];
const S = (a: string, b: string, x: Record<string, string | number | boolean> = {}) =>
  [
    { input: a, from: FROM, ...x },
    { input: b, from: FROM, ...x },
  ] as const;

const two = (o: { str: (n: string, d: string) => string | null }, text: string) => {
  const ls = exprLines(text);
  return ls;
};
void two;

function pair(o: Parameters<CronTool["run"]>[0], text: string, lang: ReturnType<typeof langOf>) {
  const ls = exprLines(text);
  if (ls.length < 2) return { error: say(["Enter at least two expressions, one per line.", "សូមបញ្ចូលយ៉ាងហោចណាស់កន្សោមពីរ មួយក្នុងមួយបន្ទាត់។"], lang) };
  const dialect = o.choice("dialect", ["auto", ...DIALECT_IDS] as const, "auto");
  const ps = ls.map((x) => parseLine(x, dialect, o.str("seed", "my-job") ?? "my-job"));
  const bad = ps.find((p) => !p.pr.ok || !p.pr.cron);
  if (bad)
    return {
      error: `${bad.expr}\n${errorsOf(bad.pr)
        .map((i) => issueText(i, lang))
        .join("\n")}`,
    };
  const crons = ps.map((p) => p.pr.cron as Cron);
  const { zone, name } = readZone(o, crons[0].tz);
  const from = readWhen(o, "from", zone, now());
  return { ps, crons, zone, name, from };
}

export const validationMoreTools: Record<string, CronTool> = {
  "cron-invalid-date-detector": mk({
    kh: "កម្មវិធីរកកាលបរិច្ឆេទមិនត្រឹមត្រូវក្នុង cron",
    ov: T(
      "Finds day-of-month and month combinations that do not exist (30 February, 31 April) or that exist only in some months or leap years.",
      "រកការផ្សំថ្ងៃក្នុងខែ និងខែដែលមិនមាន (30 កុម្ភៈ 31 មេសា) ឬមានតែក្នុងខែខ្លះ ឬឆ្នាំបង្គ្រប់។",
    ),
    use: T(
      "Use it when a job 'never runs on the 31st' or you suspect a date that does not exist.",
      "ប្រើពេលការងារ 'មិនដំណើរការថ្ងៃទី 31' ឬអ្នកសង្ស័យថាមានកាលបរិច្ឆេទដែលមិនមាន។",
    ),
    lim: L,
    opts: base(),
    s: S("0 0 31 2 *", "0 0 31 * *"),
    rel: [
      "cron-impossible-schedule-detector",
      "cron-day-of-month-parser",
      "last-day-of-month-schedule-generator",
      "cron-expression-validator",
    ],
    refs: REFS,
    input: true,
    run: (o, text) => {
      const l = loadCron(o, text);
      const found = lint(l.c, l.zone, l.from).filter((i) => ["invalidDate", "shortMonth", "leapDay", "leapOnly"].includes(i.code));
      const res = [`${say(["Expression", "កន្សោម"], l.lang)}: ${l.expr}`, ""];
      res.push(
        found.length
          ? found.map((i) => issueText(i, l.lang)).join("\n")
          : say(["No invalid or partly missing dates found.", "រកមិនឃើញកាលបរិច្ឆេទមិនត្រឹមត្រូវ ឬបាត់មួយផ្នែកទេ។"], l.lang),
      );
      return out(res.join("\n"), "cron-invalid-dates.txt", { findings: found.length });
    },
  }),
  "cron-impossible-schedule-detector": mk({
    kh: "កម្មវិធីរកកាលវិភាគមិនអាចដំណើរការ cron",
    ov: T(
      "Checks whether a schedule ever runs. It searches 100 years ahead and reports expressions that are valid but never fire, such as 30 February or a year in the past.",
      "ពិនិត្យថាកាលវិភាគដំណើរការដែរឬទេ។ វារកក្នុង 100 ឆ្នាំខាងមុខ ហើយរាយកន្សោមដែលត្រឹមត្រូវ ប៉ុន្តែមិនដែលដំណើរការ ដូចជា 30 កុម្ភៈ ឬឆ្នាំអតីតកាល។",
    ),
    use: T(
      "Use it before deploying a schedule that must run, to catch silent never-running jobs.",
      "ប្រើមុនដាក់ពង្រាយកាលវិភាគដែលត្រូវតែដំណើរការ ដើម្បីចាប់ការងារដែលមិនដំណើរការដោយស្ងៀមស្ងាត់។",
    ),
    lim: T(
      `${L[0]} "Never" means no run in the next 100 years from the reference time.`,
      `${L[1]} "មិនដែល" មានន័យថាគ្មានការដំណើរការក្នុង 100 ឆ្នាំបន្ទាប់ពីម៉ោងយោង។`,
    ),
    opts: base(),
    s: [
      { input: "0 0 30 2 *", from: FROM },
      { input: "0 0 12 ? * MON 2020", from: FROM, dialect: "quartz" },
    ],
    rel: ["cron-invalid-date-detector", "cron-expression-validator", "cron-next-execution-calculator", "specific-date-schedule-generator"],
    refs: REFS,
    input: true,
    run: (o, text) => {
      const l = loadCron(o, text);
      const first = nextRuns(l.c, l.from, 1, { zone: l.zone });
      const never = first.length === 0;
      return out(
        [
          `${say(["Expression", "កន្សោម"], l.lang)}: ${l.expr}`,
          "",
          never
            ? say(["IMPOSSIBLE: no run time exists in the next 100 years.", "មិនអាចដំណើរការ៖ គ្មានម៉ោងដំណើរការក្នុង 100 ឆ្នាំខាងមុខទេ។"], l.lang)
            : `${say(["Possible. First run", "អាចដំណើរការ។ ការដំណើរការដំបូង"], l.lang)}: ${runList(first, l.lang)}`,
        ].join("\n"),
        "cron-possible.txt",
        { possible: !never },
      );
    },
  }),
  "cron-duplicate-schedule-detector": mk({
    kh: "កម្មវិធីរកកាលវិភាគ cron ស្ទួន",
    ov: T(
      "Finds lines in a list that write the same schedule in different ways (for example 0 0 * * 0, @weekly and 0 0 * * SUN), by comparing their real run times.",
      "រកបន្ទាត់ក្នុងបញ្ជីដែលសរសេរកាលវិភាគដូចគ្នាតាមរបៀបផ្សេងគ្នា (ឧទាហរណ៍ 0 0 * * 0, @weekly និង 0 0 * * SUN) ដោយប្រៀបធៀបម៉ោងដំណើរការពិត។",
    ),
    use: T("Use it to clean up a crontab with repeated or equivalent entries.", "ប្រើដើម្បីសម្អាត crontab ដែលមានធាតុស្ទួន ឬស្មើគ្នា។"),
    lim: T(
      `${L[0]} Two lines count as duplicates when their next 400 runs are identical; commands are ignored, so identical schedules with different commands are listed too.`,
      `${L[1]} បន្ទាត់ពីររាប់ជាស្ទួនពេល 400 ការដំណើរការបន្ទាប់ដូចគ្នា ពាក្យបញ្ជាមិនត្រូវគិត ដូច្នេះកាលវិភាគដូចគ្នាជាមួយពាក្យបញ្ជាផ្សេងក៏ត្រូវរាយដែរ។`,
    ),
    opts: [linesOpt(), dialectOpt(), tzOpt(), fromOpt, seedOpt, langOpt],
    s: [
      { input: "0 0 * * 0\n@weekly\n0 0 * * SUN /bin/backup\n0 1 * * 0", from: FROM },
      { input: "*/30 * * * *\n0,30 * * * *\n0 * * * *", from: FROM },
    ],
    rel: [
      "cron-expression-comparison",
      "cron-overlapping-schedule-detector",
      "cron-schedule-conflict-detector",
      "bulk-cron-expression-validator",
    ],
    refs: REFS,
    input: true,
    run: (o, text) => {
      const lang = langOf(o);
      const p = pair(o, text, lang);
      if ("error" in p) return out(p.error ?? "", "cron-duplicates.txt");
      const groups: number[][] = [];
      p.crons.forEach((c, i) => {
        const g = groups.find((x) => sameSchedule(p.crons[x[0]], c, p.zone, p.from));
        if (g) g.push(i);
        else groups.push([i]);
      });
      const dups = groups.filter((g) => g.length > 1);
      const res = [
        `${p.crons.length} ${say(["schedules", "កាលវិភាគ"], lang)}, ${dups.length} ${say(["duplicate group(s)", "ក្រុមស្ទួន"], lang)}`,
        "",
      ];
      for (const g of dups)
        res.push(
          `${say(["Same schedule", "កាលវិភាគដូចគ្នា"], lang)}: ${explainText(p.crons[g[0]], lang)}`,
          ...g.map((i) => `  line ${i + 1}: ${p.ps[i].expr}`),
        );
      if (!dups.length) res.push(say(["No duplicates found.", "រកមិនឃើញធាតុស្ទួនទេ។"], lang));
      return out(res.join("\n"), "cron-duplicates.txt", { groups: dups.length });
    },
  }),
  "cron-overlapping-schedule-detector": overlapTool("cron-overlapping-schedule-detector", "កម្មវិធីរកកាលវិភាគ cron ត្រួតគ្នា", "overlap", [
    "cron-schedule-conflict-detector",
    "cron-duplicate-schedule-detector",
    "cron-job-runtime-overlap-calculator",
    "cron-schedule-capacity-calculator",
  ]),
  "cron-schedule-conflict-detector": overlapTool("cron-schedule-conflict-detector", "កម្មវិធីរកការប៉ះទង្គិចកាលវិភាគ cron", "conflict", [
    "cron-overlapping-schedule-detector",
    "cron-duplicate-schedule-detector",
    "cron-schedule-capacity-calculator",
    "cron-schedule-coverage-analyzer",
  ]),
  "cron-execution-frequency-analyzer": mk({
    kh: "កម្មវិធីវិភាគប្រេកង់ដំណើរការ cron",
    ov: T(
      "Counts how often a schedule runs per hour, day, week, month and year, with the exact number over the next year and the shortest and longest gap.",
      "រាប់ថាកាលវិភាគដំណើរការញឹកញាប់ប៉ុនណាក្នុងមួយម៉ោង ថ្ងៃ សប្តាហ៍ ខែ និងឆ្នាំ ជាមួយចំនួនពិតក្នុងឆ្នាំខាងមុខ និងចន្លោះខ្លីបំផុត និងវែងបំផុត។",
    ),
    use: T("Use it to see the load a schedule creates before you enable it.", "ប្រើដើម្បីមើលបន្ទុកដែលកាលវិភាគបង្កើត មុនពេលបើកវា។"),
    lim: T(
      `${L[0]} Counts cover the 365 days after the reference time, so the DST days of that period are included.`,
      `${L[1]} ចំនួនគ្របដណ្តប់ 365 ថ្ងៃបន្ទាប់ពីម៉ោងយោង ដូច្នេះថ្ងៃ DST នៃរយៈពេលនោះត្រូវបានរួមបញ្ចូល។`,
    ),
    opts: base(),
    s: S("*/15 9-17 * * 1-5", "0 0 1 * *"),
    rel: [
      "cron-excessive-frequency-detector",
      "cron-executions-per-day-calculator",
      "cron-schedule-gap-analyzer",
      "cron-execution-frequency-calculator",
    ],
    refs: REFS,
    input: true,
    run: (o, text) => {
      const l = loadCron(o, text);
      const f = frequency(l.c, l.zone, l.from);
      const runs = nextRuns(l.c, l.from, 500, { zone: l.zone });
      const st = intervalStats(runs);
      const r = (n: number) => (Math.round(n * 100) / 100).toString();
      return out(
        [
          `${say(["Expression", "កន្សោម"], l.lang)}: ${l.expr}`,
          `${explainText(l.c, l.lang)}`,
          "",
          `${say(["Per year (exact)", "ក្នុងមួយឆ្នាំ (ពិតប្រាកដ)"], l.lang)}: ${f.perYear}`,
          `${say(["Per month (average)", "ក្នុងមួយខែ (មធ្យម)"], l.lang)}: ${r(f.perMonth)}`,
          `${say(["Per week (average)", "ក្នុងមួយសប្តាហ៍ (មធ្យម)"], l.lang)}: ${r(f.perWeek)}`,
          `${say(["Per day (average)", "ក្នុងមួយថ្ងៃ (មធ្យម)"], l.lang)}: ${r(f.perDay)}`,
          `${say(["Per hour (average)", "ក្នុងមួយម៉ោង (មធ្យម)"], l.lang)}: ${r(f.perDay / 24)}`,
          "",
          `${say(["Shortest gap", "ចន្លោះខ្លីបំផុត"], l.lang)}: ${runs.length > 1 ? duration(st.min, l.lang) : "-"}`,
          `${say(["Longest gap", "ចន្លោះវែងបំផុត"], l.lang)}: ${runs.length > 1 ? duration(st.max, l.lang) : "-"}`,
          `${say(["Average gap", "ចន្លោះមធ្យម"], l.lang)}: ${runs.length > 1 ? duration(st.avg, l.lang) : "-"}`,
          `(${say(["gaps measured over the next", "ចន្លោះវាស់លើ"], l.lang)} ${runs.length} ${say(["runs", "ការដំណើរការបន្ទាប់"], l.lang)})`,
        ].join("\n"),
        "cron-frequency.txt",
        { perYear: f.perYear },
      );
    },
  }),
  "cron-excessive-frequency-detector": mk({
    kh: "កម្មវិធីរកភាពញឹកញាប់ហួសហេតុ cron",
    ov: T(
      "Warns when a schedule runs more often than a threshold you set (default: more than once a minute or more than 1440 times a day) and names the platform minimums it breaks.",
      "ព្រមានពេលកាលវិភាគដំណើរការញឹកជាងកម្រិតដែលអ្នកកំណត់ (លំនាំដើម៖ ច្រើនជាងម្តងក្នុងមួយនាទី ឬច្រើនជាង 1440 ដងក្នុងមួយថ្ងៃ) និងរាយអប្បបរមារបស់វេទិកាដែលវាបំពាន។",
    ),
    use: T(
      "Use it to catch '* * * * *' and similar schedules that hammer a server or exceed a quota.",
      "ប្រើដើម្បីចាប់ '* * * * *' និងកាលវិភាគស្រដៀងគ្នាដែលវាយសេវាកម្ម ឬលើសកូតា។",
    ),
    lim: T(
      `${L[0]} Platform minimums come from the dialect documentation (for example GitHub Actions: 5 minutes); managed services can add their own quotas.`,
      `${L[1]} អប្បបរមារបស់វេទិកាមកពីឯកសារគ្រាមភាសា (ឧទាហរណ៍ GitHub Actions៖ 5 នាទី) ហើយសេវាគ្រប់គ្រងអាចមានកូតារបស់ខ្លួន។`,
    ),
    opts: [
      ...base(),
      numOpt(
        "maxPerDay",
        1440,
        1,
        1_000_000,
        "Report when the schedule runs more than this many times per day on average.",
        "រាយការណ៍ពេលកាលវិភាគដំណើរការច្រើនជាងចំនួននេះក្នុងមួយថ្ងៃជាមធ្យម។",
      ),
    ],
    s: S("* * * * *", "0 */2 * * *"),
    rel: [
      "cron-execution-frequency-analyzer",
      "cron-executions-per-day-calculator",
      "cron-schedule-capacity-calculator",
      "cron-expression-validator",
    ],
    refs: REFS,
    input: true,
    run: (o, text) => {
      const l = loadCron(o, text);
      const f = frequency(l.c, l.zone, l.from);
      const max = o.int("maxPerDay", 1440, 1, 1_000_000);
      const runs = nextRuns(l.c, l.from, 200, { zone: l.zone });
      const minGap = runs.length > 1 ? intervalStats(runs).min / 60_000 : Infinity;
      const res = [
        `${say(["Expression", "កន្សោម"], l.lang)}: ${l.expr}`,
        `~${Math.round(f.perDay * 100) / 100} ${say(["runs/day", "ដំណើរការ/ថ្ងៃ"], l.lang)}, ${say(["shortest gap", "ចន្លោះខ្លីបំផុត"], l.lang)} ${Number.isFinite(minGap) ? duration(minGap * 60_000, l.lang) : "-"}`,
        "",
      ];
      let flagged = 0;
      if (f.perDay > max) {
        flagged += 1;
        res.push(say([`EXCESSIVE: more than ${max} runs per day.`, `ហួសហេតុ៖ ច្រើនជាង ${max} ដងក្នុងមួយថ្ងៃ។`], l.lang));
      }
      if (minGap < 1) {
        flagged += 1;
        res.push(say(["EXCESSIVE: runs more than once a minute.", "ហួសហេតុ៖ ដំណើរការច្រើនជាងម្តងក្នុងមួយនាទី។"], l.lang));
      }
      for (const id of DIALECT_IDS) {
        const m = DIALECTS[id].minIntervalMinutes;
        if (m && minGap < m) {
          flagged += 1;
          res.push(
            `${DIALECT_NAMES[id][0]}: ${say(["documented shortest interval", "ចន្លោះខ្លីបំផុតដែលបានបញ្ជាក់"], l.lang)} ${m} ${say(["min", "នាទី"], l.lang)}.`,
          );
        }
      }
      if (!flagged) res.push(say(["OK: the frequency is below the thresholds.", "OK៖ ប្រេកង់ទាបជាងកម្រិត។"], l.lang));
      return out(res.join("\n"), "cron-excessive.txt", { flagged });
    },
  }),
  "cron-schedule-gap-analyzer": mk({
    kh: "កម្មវិធីវិភាគចន្លោះកាលវិភាគ cron",
    ov: T(
      "Lists the distinct gaps between consecutive runs and how often each occurs, which shows uneven schedules such as */7 minutes or monthly runs on the 31st.",
      "រាយចន្លោះផ្សេងៗរវាងការដំណើរការជាប់គ្នា និងចំនួនដងនីមួយៗ ដែលបង្ហាញកាលវិភាគមិនស្មើ ដូចជា */7 នាទី ឬដំណើរការប្រចាំខែថ្ងៃទី 31។",
    ),
    use: T(
      "Use it to confirm that runs are evenly spaced, or to see the longest quiet period.",
      "ប្រើដើម្បីបញ្ជាក់ថាការដំណើរការមានចន្លោះស្មើគ្នា ឬមើលរយៈពេលស្ងាត់វែងបំផុត។",
    ),
    lim: L,
    opts: [...base(), numOpt("count", 200, 2, 1000, "How many runs to measure.", "ចំនួនការដំណើរការដែលត្រូវវាស់។")],
    s: S("*/7 * * * *", "0 0 31 * *"),
    rel: [
      "cron-minimum-execution-interval-calculator",
      "cron-maximum-execution-interval-calculator",
      "cron-step-value-inspector",
      "cron-execution-frequency-analyzer",
    ],
    refs: REFS,
    input: true,
    run: (o, text) => {
      const l = loadCron(o, text);
      const runs = nextRuns(l.c, l.from, o.int("count", 200, 2, 1000), { zone: l.zone });
      if (runs.length < 2)
        return out(
          `${say(["Expression", "កន្សោម"], l.lang)}: ${l.expr}\n${say(["Fewer than two runs exist.", "មានការដំណើរការតិចជាងពីរ។"], l.lang)}`,
          "cron-gaps.txt",
        );
      const st = intervalStats(runs);
      return out(
        [
          `${say(["Expression", "កន្សោម"], l.lang)}: ${l.expr}`,
          `${runs.length} ${say(["runs", "ការដំណើរការ"], l.lang)}: ${runs[0].local} -> ${runs[runs.length - 1].local}`,
          "",
          `${say(["Shortest", "ខ្លីបំផុត"], l.lang)}: ${duration(st.min, l.lang)}`,
          `${say(["Longest", "វែងបំផុត"], l.lang)}: ${duration(st.max, l.lang)}`,
          `${say(["Average", "មធ្យម"], l.lang)}: ${duration(st.avg, l.lang)}`,
          "",
          say(["Gaps (most common first):", "ចន្លោះ (ញឹកញាប់បំផុតមុន)៖"], l.lang),
          ...st.distinct.map((d) => `  ${duration(d.gap, l.lang).padEnd(18)} x ${d.times}`),
          "\n" +
            (st.min === st.max
              ? say(["Evenly spaced.", "ចន្លោះស្មើគ្នា។"], l.lang)
              : say(["Uneven: the gaps differ.", "មិនស្មើ៖ ចន្លោះខុសគ្នា។"], l.lang)),
        ].join("\n"),
        "cron-gaps.txt",
        { min: st.min, max: st.max },
      );
    },
  }),
  "cron-schedule-coverage-analyzer": mk({
    kh: "កម្មវិធីវិភាគការគ្របដណ្តប់កាលវិភាគ cron",
    ov: T(
      "Shows which hours of the day and which days of the week a schedule covers over the next 90 days, as a small hour-by-weekday table.",
      "បង្ហាញម៉ោងណាក្នុងថ្ងៃ និងថ្ងៃណាក្នុងសប្តាហ៍ដែលកាលវិភាគគ្របដណ្តប់ក្នុង 90 ថ្ងៃបន្ទាប់ ជាតារាងម៉ោង-តាមថ្ងៃក្នុងសប្តាហ៍។",
    ),
    use: T(
      "Use it to check that a job covers business hours, or to find the quiet hours for maintenance.",
      "ប្រើដើម្បីពិនិត្យថាការងារគ្របដណ្តប់ម៉ោងធ្វើការ ឬរកម៉ោងស្ងាត់សម្រាប់ថែទាំ។",
    ),
    lim: T(
      `${L[0]} The table counts runs of the first 5000 runs inside 90 days; 0 is shown as a dot.`,
      `${L[1]} តារាងរាប់ការដំណើរការ 5000 ដំបូងក្នុង 90 ថ្ងៃ ហើយ 0 បង្ហាញជាចុច។`,
    ),
    opts: base(),
    s: S("*/20 9-17 * * 1-5", "0 */6 * * *"),
    rel: [
      "cron-execution-frequency-analyzer",
      "cron-execution-window-calculator",
      "business-hours-cron-generator",
      "cron-schedule-gap-analyzer",
    ],
    refs: REFS,
    input: true,
    run: (o, text) => {
      const l = loadCron(o, text);
      const end = l.from + 90 * 86_400_000;
      const runs = nextRuns(l.c, l.from, 1000, { zone: l.zone }).filter((r) => r.utc < end);
      const grid: number[][] = Array.from({ length: 7 }, () => Array(24).fill(0));
      for (const r of runs) {
        const [d, t] = r.local.split(" ");
        const [y, m, dd] = d.split("-").map(Number);
        const wd = new Date(Date.UTC(y, m - 1, dd)).getUTCDay();
        grid[wd][Number(t.slice(0, 2))] += 1;
      }
      const names = l.lang === "kh" ? ["អា", "ច", "អ", "ព", "ព្រ", "សុ", "ស"] : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
      const res = [
        `${say(["Expression", "កន្សោម"], l.lang)}: ${l.expr}`,
        `${runs.length}${runs.length >= 1000 ? "+" : ""} ${say(["runs in 90 days", "ការដំណើរការក្នុង 90 ថ្ងៃ"], l.lang)} (${l.zoneName})`,
        "",
        "     " + Array.from({ length: 24 }, (_, h) => String(h).padStart(3, " ")).join(""),
      ];
      grid.forEach((row, i) => res.push(`${names[i]}  ` + row.map((n) => (n ? String(n).padStart(3, " ") : "  .")).join("")));
      const idle = [...Array(24).keys()].filter((h) => grid.every((r) => r[h] === 0));
      res.push(
        "",
        `${say(["Hours with no run on any day", "ម៉ោងដែលគ្មានការដំណើរការគ្រប់ថ្ងៃ"], l.lang)}: ${idle.length ? idle.join(", ") : "-"}`,
      );
      return out(res.join("\n"), "cron-coverage.txt", { runs: runs.length });
    },
  }),
  "cron-day-of-month-and-day-of-week-analyzer": mk({
    kh: "កម្មវិធីវិភាគថ្ងៃក្នុងខែ និងថ្ងៃក្នុងសប្តាហ៍ cron",
    ov: T(
      "Explains how the day-of-month and day-of-week fields combine in the chosen dialect (OR in Vixie cron, AND in Quartz, Spring and EventBridge) and shows the next days that match.",
      "ពន្យល់ពីរបៀបដែលវាលថ្ងៃក្នុងខែ និងថ្ងៃក្នុងសប្តាហ៍ផ្សំគ្នាក្នុងគ្រាមភាសាដែលបានជ្រើស (OR ក្នុង Vixie cron, AND ក្នុង Quartz Spring និង EventBridge) ហើយបង្ហាញថ្ងៃបន្ទាប់ដែលត្រូវ។",
    ),
    use: T(
      "Use it for expressions such as 0 9 13 * 5 that surprise people by running on every Friday and on the 13th.",
      "ប្រើសម្រាប់កន្សោមដូចជា 0 9 13 * 5 ដែលធ្វើឱ្យមនុស្សភ្ញាក់ផ្អើលដោយដំណើរការរាល់ថ្ងៃសុក្រ និងថ្ងៃទី 13។",
    ),
    lim: T(`${L[0]} Dialects that I have not documented as OR/AND are treated by the rule written in their limit text.`, `${L[1]}`),
    opts: base(),
    s: S("0 9 13 * 5", "0 9 13 * *"),
    rel: ["cron-wildcard-inspector", "cron-day-of-week-parser", "cron-day-of-month-parser", "cron-special-character-inspector"],
    refs: REFS,
    input: true,
    run: (o, text) => {
      const l = loadCron(o, text);
      const d = DIALECTS[l.dialect];
      const f = l.c.fields;
      const both = f.dom.items.length > 0 && f.dow.items.length > 0 && !f.dom.question && !f.dow.question;
      const restricted = !f.dom.star && !f.dow.star;
      const effective = d.rule === "or" && restricted && !f.dom.starFlag && !f.dow.starFlag && both ? "OR" : "AND";
      const days = new Set<string>();
      for (const r of nextRuns(l.c, l.from, 400, { zone: l.zone })) days.add(r.local.slice(0, 10));
      const res = [
        `${say(["Expression", "កន្សោម"], l.lang)}: ${l.expr}  (${d.label})`,
        `${say(["day of month", "ថ្ងៃនៃខែ"], l.lang)}: ${f.dom.text}`,
        `${say(["day of week", "ថ្ងៃនៃសប្តាហ៍"], l.lang)}: ${f.dow.text}`,
        "",
        `${say(["Rule used", "ច្បាប់ដែលប្រើ"], l.lang)}: ${effective === "OR" ? say(["a day matches when EITHER field matches (Vixie OR rule)", "ថ្ងៃត្រូវពេលវាលណាមួយត្រូវ (ច្បាប់ OR របស់ Vixie)"], l.lang) : say(["a day must match BOTH fields", "ថ្ងៃត្រូវតែត្រូវវាលទាំងពីរ"], l.lang)}`,
        "",
        `${say(["Next matching days", "ថ្ងៃដែលត្រូវបន្ទាប់"], l.lang)}:`,
        ...[...days].slice(0, 12).map((x) => `  ${x}`),
      ];
      return out(res.join("\n"), "cron-day-rule.txt", { rule: effective });
    },
  }),
  "bulk-cron-expression-validator": mk({
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់កន្សោម cron ជាបណ្តុំ",
    ov: T(
      "Validates many expressions at once, one per line: a table of valid and invalid lines with the first error, plus counts. Crontab lines with commands are accepted.",
      "ផ្ទៀងផ្ទាត់កន្សោមច្រើនក្នុងពេលតែមួយ មួយក្នុងមួយបន្ទាត់៖ តារាងបន្ទាត់ត្រឹមត្រូវ និងមិនត្រឹមត្រូវ ជាមួយកំហុសដំបូង និងចំនួន។ ទទួលបន្ទាត់ crontab ដែលមានពាក្យបញ្ជា។",
    ),
    use: T(
      "Use it to check a whole crontab or a config repository before you deploy.",
      "ប្រើដើម្បីពិនិត្យ crontab ទាំងមូល ឬ repository កំណត់រចនាសម្ព័ន្ធ មុនដាក់ពង្រាយ។",
    ),
    lim: T(
      `${L[0]} Up to 20,000 lines per run. Warnings are counted but not listed; use the single validator for details.`,
      `${L[1]} អតិបរមា 20,000 បន្ទាត់ក្នុងមួយដង។ ការព្រមានត្រូវរាប់ ប៉ុន្តែមិនរាយ សូមប្រើឧបករណ៍ផ្ទៀងផ្ទាត់តែមួយសម្រាប់ព័ត៌មានលម្អិត។`,
    ),
    opts: [
      linesOpt(),
      dialectOpt(),
      seedOpt,
      langOpt,
      boolOpt("onlyInvalid", false, "List only the invalid lines.", "រាយតែបន្ទាត់មិនត្រឹមត្រូវ។"),
    ],
    s: [
      { input: "*/5 * * * *\n0 9 * * 1-5 /bin/report\n61 * * * *\n@daily" },
      { input: "0 0 12 ? * MON\n0 0 12 * * ?\n0 0 12 ? * 8\nrate(5 minutes)", onlyInvalid: true },
    ],
    rel: ["cron-expression-validator", "bulk-cron-expression-explainer", "bulk-cron-dialect-converter", "cron-syntax-checker"],
    refs: REFS,
    input: true,
    run: (o, text) => {
      const lang = langOf(o);
      const dialect = o.choice("dialect", ["auto", ...DIALECT_IDS] as const, "auto");
      const only = o.bool("onlyInvalid", false);
      const lines = exprLines(text);
      let ok = 0;
      let warn = 0;
      const rows: string[] = [];
      lines.forEach((ln, i) => {
        const v = verdictOf(ln, dialect, o.str("seed", "my-job") ?? "my-job");
        if (v.ok) {
          ok += 1;
          if (v.warnings.length) warn += 1;
        }
        if (only && v.ok) return;
        rows.push(
          `${String(i + 1).padStart(4, " ")}  ${v.ok ? "VALID  " : "INVALID"}  ${v.line}${v.ok ? `   [${DIALECT_NAMES[v.pr.dialect][0]}${v.warnings.length ? `, ${v.warnings.length} warning(s)` : ""}]` : `\n        ${say(v.errors[0]?.msg ?? ["invalid", "មិនត្រឹមត្រូវ"], lang)}`}`,
        );
      });
      return out(
        [
          `${lines.length} ${say(["lines", "បន្ទាត់"], lang)}: ${ok} valid, ${lines.length - ok} invalid, ${warn} with warnings`,
          "",
          ...rows,
        ].join("\n"),
        "cron-bulk-validation.txt",
        { valid: ok, invalid: lines.length - ok },
      );
    },
  }),
};

function overlapTool(slug: string, kh: string, kind: "overlap" | "conflict", rel: string[]): CronTool {
  return mk({
    kh,
    ov: T(
      kind === "overlap"
        ? "Finds the moments when two or more schedules run at the same minute, over the next runs, and lists the first collisions."
        : "Finds conflicts between schedules: runs at the same minute and runs that start within a window of each other (default 5 minutes), so that jobs which should not run together are spotted.",
      kind === "overlap"
        ? "រកពេលដែលកាលវិភាគពីរ ឬច្រើនដំណើរការនាទីតែមួយ ក្នុងការដំណើរការបន្ទាប់ ហើយរាយការប៉ះគ្នាដំបូង។"
        : "រកការប៉ះទង្គិចរវាងកាលវិភាគ៖ ការដំណើរការនាទីតែមួយ និងការដំណើរការចាប់ផ្តើមក្នុងបង្អួចជិតគ្នា (លំនាំដើម 5 នាទី) ដើម្បីរកការងារដែលមិនគួរដំណើរការជាមួយគ្នា។",
    ),
    use: T(
      "Use it to spread out jobs that hit the same database or API, or to avoid backups starting together.",
      "ប្រើដើម្បីបែងចែកការងារដែលប៉ះមូលដ្ឋានទិន្នន័យ ឬ API តែមួយ ឬជៀសវាងការបម្រុងទុកចាប់ផ្តើមជាមួយគ្នា។",
    ),
    lim: T(
      `${L[0]} It compares the next 1000 runs of each schedule; collisions that start later are not seen. Job run time is not known here: use the runtime overlap calculator for that.`,
      `${L[1]} វាប្រៀបធៀប 1000 ការដំណើរការបន្ទាប់នៃកាលវិភាគនីមួយៗ ការប៉ះគ្នាដែលចាប់ផ្តើមក្រោយមើលមិនឃើញ។ រយៈពេលដំណើរការការងារមិនស្គាល់នៅទីនេះទេ សូមប្រើឧបករណ៍គណនាការត្រួតគ្នារយៈពេលដំណើរការ។`,
    ),
    opts: [
      linesOpt("Two or more expressions, one per line.", "កន្សោមពីរ ឬច្រើន មួយក្នុងមួយបន្ទាត់។"),
      dialectOpt(),
      tzOpt(),
      fromOpt,
      seedOpt,
      langOpt,
      numOpt(
        "window",
        kind === "conflict" ? 5 : 0,
        0,
        1440,
        "Also report runs that start within this many minutes of each other (0 = same minute only).",
        "ក៏រាយការណ៍ការដំណើរការដែលចាប់ផ្តើមក្នុងរយៈនាទីនេះពីគ្នា (0 = នាទីតែមួយប៉ុណ្ណោះ)។",
      ),
    ],
    s: [
      kind === "conflict" ? { input: "0 2 * * *\n3 2 * * *\n30 3 * * *", from: FROM } : { input: "0 * * * *\n*/15 * * * *", from: FROM },
      { input: "0 2 * * *\n5 2 * * *\n30 3 * * *", from: FROM, window: 10 },
    ],
    rel,
    refs: REFS,
    input: true,
    run: (o, text) => {
      const lang = langOf(o);
      const p = pair(o, text, lang);
      if ("error" in p) return out(p.error ?? "", `${slug}.txt`);
      const win = o.int("window", kind === "conflict" ? 5 : 0, 0, 1440) * 60_000;
      const lists = p.crons.map((c) => nextRuns(c, p.from, 1000, { zone: p.zone }).map((r) => r.utc));
      const hits: { a: number; b: number; t: number; d: number }[] = [];
      for (let a = 0; a < lists.length; a += 1)
        for (let b = a + 1; b < lists.length; b += 1) {
          let j = 0;
          for (const t of lists[a]) {
            while (j < lists[b].length && lists[b][j] < t - win) j += 1;
            for (let k = j; k < lists[b].length && lists[b][k] <= t + win; k += 1) {
              hits.push({ a, b, t, d: lists[b][k] - t });
              if (hits.length > 5000) break;
            }
            if (hits.length > 5000) break;
          }
        }
      hits.sort((x, y) => x.t - y.t);
      const res = [
        `${p.crons.length} ${say(["schedules", "កាលវិភាគ"], lang)} (${p.name})`,
        ...p.ps.map((q, i) => `  ${i + 1}. ${q.expr}  -  ${explainText(p.crons[i], lang)}`),
        "",
        win
          ? `${say(["Counting runs that start within", "រាប់ការដំណើរការដែលចាប់ផ្តើមក្នុងរយៈ"], lang)} ${win / 60_000} ${say(["min of each other (conflicts)", "នាទីពីគ្នា (ការប៉ះទង្គិច)"], lang)}`
          : say(
              [
                "Counting only runs in the same minute (overlaps); set Window to also catch near misses.",
                "រាប់តែការដំណើរការក្នុងនាទីតែមួយ (ការត្រួតគ្នា)។ កំណត់ Window ដើម្បីចាប់ការជិតគ្នាផងដែរ។",
              ],
              lang,
            ),
        "",
      ];
      if (!hits.length) res.push(say(["No overlap found in the next runs.", "រកមិនឃើញការត្រួតគ្នាក្នុងការដំណើរការបន្ទាប់ទេ។"], lang));
      else {
        res.push(`${hits.length}${hits.length > 5000 ? "+" : ""} ${say(["collisions. First ones", "ការប៉ះគ្នា។ ដំបូងៗ"], lang)}:`);
        for (const h of hits.slice(0, 15))
          res.push(
            `  ${new Date(h.t).toISOString().slice(0, 16).replace("T", " ")}Z  #${h.a + 1} & #${h.b + 1}${h.d ? `  (+${Math.round(h.d / 60_000)} ${say(["min", "នាទី"], lang)})` : `  (${say(["same minute", "នាទីដូចគ្នា"], lang)})`}`,
          );
      }
      return out(res.join("\n"), `${slug}.txt`, { collisions: hits.length });
    },
  });
}
void canonical;
