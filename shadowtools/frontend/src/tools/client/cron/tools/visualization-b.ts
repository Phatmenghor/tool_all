/* Cron visualization, part 2: several jobs together (timeline, overlap, comparison, conflicts) and the scenario testers (zones, DST, leap year, month end, business days, test cases, boundaries). */
import type { CronTool } from "../core/spec";
import { bool, invalid, num, opt, selD, tool, txt, inputD, lines } from "../core/c-kit";
import { bilingual, isoZ, table } from "../core/c-log";
import { cronOf, runsAfter, tryCron, zoneOf, parseWhen } from "../core/c-engine";
import { now } from "../core/clock";
import {
  DAY,
  DAYS,
  SCHED_OPTS,
  T,
  ZONE,
  addDays,
  countIn,
  dayStart,
  laneChart,
  limitWith,
  localParts,
  page,
  runsOf,
  viz,
  win,
  esc,
  heatGrid,
  dowName,
  DIALECT,
  FROM,
} from "../core/c-viz";
import { DIALECT_IDS, type DialectId } from "../core/cron-dialects";
import { out } from "../core/c-kit";

const REFS = ["man-crontab-5", "iana-tz"];
const two = (n: number) => String(n).padStart(2, "0");
const S = (e: Record<string, string | number | boolean> = {}) => ({ from: "2026-01-15T00:00:00Z", ...e });
const JOBS_SAMPLE = "backup: 0 2 * * *\nreport: */30 1-4 * * *\ncleanup: 15 2 * * 0";
const JOBS = inputD([
  "One job per line as name: expression (or just the expression). Up to 20 jobs.",
  "មួយការងារក្នុងមួយបន្ទាត់ជា name: expression (ឬគ្រាន់តែកន្សោម)។ រហូតដល់ 20 ការងារ។",
]);

interface Job {
  name: string;
  expr: string;
}
function parseJobs(text: string, dialect: DialectId): { jobs: (Job & { cron: ReturnType<typeof cronOf> })[] } {
  const ls = lines(text, 20, true);
  if (ls.length > 20) invalid("more than 20 jobs");
  const jobs = ls.map((l, i) => {
    const m = /^([A-Za-z0-9_.-]{1,40})\s*:\s*(.+)$/.exec(l.trim());
    const name = m ? m[1] : `job${i + 1}`;
    const expr = (m ? m[2] : l).trim();
    return { name, expr, cron: cronOf(expr, dialect) };
  });
  return { jobs };
}
const mark = (o: { str: (n: string, d?: string | null) => string | null }) => (o.str("dialect", "unix") ?? "unix") as DialectId;
const MULTI = [JOBS, DIALECT, ZONE, FROM];

const multiTimeline = tool({
  kh: "បន្ទាត់ពេលវេលានៃការងារ Cron ច្រើន",
  ov: [
    "Draws several jobs on one time axis, one lane each, so you can see which ones start together or in a cluster.",
    "គូរការងារច្រើនលើអ័ក្សពេលវេលាមួយ ម្នាក់មួយគន្លង ដើម្បីមើលថាតើការងារណាចាប់ផ្តើមជាមួយគ្នា ឬជាចង្កោម។",
  ],
  use: ["Use it when a night batch starts to feel crowded.", "ប្រើពេលបណ្តុំយប់ចាប់ផ្តើមមានអ្នកច្រើន។"],
  limit: limitWith(
    "Up to 20 jobs; each mark is a start (width does not show the duration).",
    "រហូតដល់ 20 ការងារ៖ ស្លាកនីមួយៗជាការចាប់ផ្តើម (ទទឹងមិនបង្ហាញរយៈពេលទេ)។",
  ),
  input: true,
  options: [...MULTI, num("hours", 24, ["Window length in hours.", "ប្រវែងបង្អួចជាម៉ោង។"], 1, 168)],
  samples: [S({ input: JOBS_SAMPLE }), { input: "a: 0 * * * *\nb: 30 * * * *", hours: 6, scheduleZone: "Asia/Phnom_Penh" }],
  related: ["cron-schedule-timeline", "cron-schedule-overlap-visualizer", "cron-schedule-conflict-simulator"],
  refs: REFS,
  run: (o, text) => {
    const { jobs } = parseJobs(text, mark(o));
    const w = win(o, 1, false, undefined, "* * * * *");
    const to = w.from + o.int("hours", 24, 1, 168) * 3_600_000;
    const lanes = jobs.map((j) => ({
      label: j.name,
      spans: runsOf({ ...w, cron: j.cron, to }).runs.map((r) => [r.utc, r.utc + Math.max(60_000, (to - w.from) / 400)] as [number, number]),
    }));
    return viz(
      page(
        T("Multiple job timeline", "បន្ទាត់ពេលវេលានៃការងារច្រើន"),
        [`${jobs.length} ${T("jobs", "ការងារ")} (${w.zone.id})`],
        laneChart(T("Jobs", "ការងារ"), w.from, to, lanes, w.zone),
        ["job", "expression", "runs in window"],
        jobs.map((j, i) => [j.name, j.expr, lanes[i].spans.length]),
      ),
      "cron-multi-timeline",
      { jobs: jobs.length },
    );
  },
});

/** Minutes of the window at which at least two jobs start in the same minute. */
function startsPerMinute(jobs: ReturnType<typeof parseJobs>["jobs"], w: ReturnType<typeof win>, to: number): Map<number, string[]> {
  const m = new Map<number, string[]>();
  for (const j of jobs)
    for (const r of runsOf({ ...w, cron: j.cron, to }, 1000).runs)
      m.set(Math.floor(r.utc / 60000), [...(m.get(Math.floor(r.utc / 60000)) ?? []), j.name]);
  return m;
}
const overlap = tool({
  kh: "កម្មវិធីបង្ហាញការត្រួតគ្នានៃកាលវិភាគ Cron",
  ov: [
    "Finds the minutes in which two or more jobs start together and shows them on a time axis, with the names that collide.",
    "រកនាទីដែលការងារពីរឬច្រើនចាប់ផ្តើមជាមួយគ្នា ហើយបង្ហាញលើអ័ក្សពេលវេលា ជាមួយឈ្មោះដែលប៉ះគ្នា។",
  ],
  use: ["Use it to find a clash before the 02:00 pile-up happens.", "ប្រើដើម្បីរកការប៉ះគ្នាមុនការកកស្ទះម៉ោង 02:00 កើតឡើង។"],
  limit: limitWith(
    "Compares start minutes only: it does not know how long each job runs. Use the conflict simulator for durations.",
    "ប្រៀបធៀបនាទីចាប់ផ្តើមតែប៉ុណ្ណោះ៖ វាមិនដឹងថាការងារនីមួយៗដំណើរការយូរប៉ុនណាទេ។ ប្រើកម្មវិធីក្លែងធ្វើការប៉ះគ្នាសម្រាប់រយៈពេល។",
  ),
  input: true,
  options: [...MULTI, DAYS(7, 31)],
  samples: [S({ input: JOBS_SAMPLE, days: 3 }), { input: "a: 0 * * * *\nb: 0 */2 * * *\nc: 30 * * * *", days: 1 }],
  related: ["cron-multiple-job-timeline", "cron-schedule-conflict-simulator", "cron-job-execution-order-generator"],
  refs: REFS,
  run: (o, text) => {
    const { jobs } = parseJobs(text, mark(o));
    const w = win(o, o.int("days", 7, 1, 31), false, undefined, "* * * * *");
    const m = startsPerMinute(jobs, w, w.to);
    const clashes = [...m].filter(([, n]) => new Set(n).size > 1).sort((a, b) => a[0] - b[0]);
    const spans = clashes.slice(0, 500).map(([t]) => [t * 60000, t * 60000 + 60000] as [number, number]);
    return viz(
      page(
        T("Schedule overlap", "ការត្រួតគ្នានៃកាលវិភាគ"),
        [`${clashes.length} ${T("minutes with two or more different jobs starting", "នាទីដែលការងារផ្សេងគ្នាពីរឬច្រើនចាប់ផ្តើម")}`],
        laneChart(T("Clashes", "ការប៉ះគ្នា"), w.from, w.to, [{ label: "clash", spans }], w.zone),
        ["minute (UTC)", "jobs"],
        clashes.slice(0, 300).map(([t, n]) => [isoZ(t * 60000), [...new Set(n)].join(", ")]),
      ),
      "cron-overlap",
      { clashes: clashes.length },
    );
  },
});

const compare = tool({
  kh: "ការប្រៀបធៀបកាលវិភាគ Cron",
  ov: [
    "Compares two schedules over a window: the number of runs, the minutes they both fire in, the first runs of each and whether they ever coincide.",
    "ប្រៀបធៀបកាលវិភាគពីរក្នុងបង្អួច៖ ចំនួនការដំណើរការ នាទីដែលពួកគេបាញ់ទាំងពីរ ការដំណើរការដំបូងរបស់នីមួយៗ និងថាតើពួកគេស្របគ្នាឬអត់។",
  ],
  use: ["Use it to check that a rewritten expression still means the same.", "ប្រើដើម្បីពិនិត្យថាកន្សោមដែលសរសេរឡើងវិញនៅតែមានន័យដូចគ្នា។"],
  limit: limitWith(
    "Compares one window (up to 90 days); two expressions that agree in that window may still differ outside it.",
    "ប្រៀបធៀបបង្អួចមួយ (រហូតដល់ 90 ថ្ងៃ)៖ កន្សោមពីរដែលស្របគ្នាក្នុងបង្អួចនោះអាចនៅតែខុសគ្នានៅខាងក្រៅ។",
  ),
  options: [
    txt("scheduleA", "0 9 * * 1-5", ["First expression.", "កន្សោមទីមួយ។"]),
    txt("scheduleB", "0 9 * * MON-FRI", ["Second expression.", "កន្សោមទីពីរ។"]),
    DIALECT,
    ZONE,
    FROM,
    DAYS(30, 90),
  ],
  samples: [
    S({ scheduleA: "0 9 * * 1-5", scheduleB: "0 9 * * MON-FRI" }),
    S({ scheduleA: "*/15 * * * *", scheduleB: "0,30 * * * *", days: 2 }),
  ],
  related: ["cron-expression-playground", "cron-schedule-overlap-visualizer", "cron-schedule-frequency-chart"],
  refs: REFS,
  run: (o) => {
    const days = o.int("days", 30, 1, 90);
    const w = win(
      { ...o, str: (n: string, d?: string | null) => (n === "schedule" ? o.str("scheduleA", d) : o.str(n, d)) } as typeof o,
      days,
    );
    const b = cronOf(o.str("scheduleB", "") ?? "", mark(o));
    const A = runsOf(w, 1000);
    const B = runsOf({ ...w, cron: b }, 1000);
    const sa = new Set(A.runs.map((r) => r.utc));
    const both = B.runs.filter((r) => sa.has(r.utc)).length;
    const same = A.runs.length === B.runs.length && both === A.runs.length && !A.truncated;
    const first = (r: typeof A.runs) =>
      r
        .slice(0, 3)
        .map((x) => x.local)
        .join("; ") || "-";
    return viz(
      page(
        T("Schedule comparison", "ការប្រៀបធៀបកាលវិភាគ"),
        [
          same
            ? T("Both schedules fire at exactly the same instants in this window.", "កាលវិភាគទាំងពីរបាញ់នៅពេលដូចគ្នាបេះបិទក្នុងបង្អួចនេះ។")
            : T("The schedules differ in this window.", "កាលវិភាគខុសគ្នាក្នុងបង្អួចនេះ។"),
        ],
        "",
        ["", "A", "B"],
        [
          ["expression", o.str("scheduleA", "") ?? "", o.str("scheduleB", "") ?? ""],
          ["runs", A.runs.length + (A.truncated ? "+" : ""), B.runs.length + (B.truncated ? "+" : "")],
          ["shared instants", both, both],
          ["first runs", first(A.runs), first(B.runs)],
        ],
        A.truncated || B.truncated ? [T("Comparison stops at 1,000 runs per schedule.", "ការប្រៀបធៀបឈប់នៅ 1,000 ដងក្នុងមួយកាលវិភាគ។")] : [],
      ),
      "cron-comparison",
      { same },
    );
  },
});

const conflict = tool({
  kh: "កម្មវិធីក្លែងធ្វើការប៉ះគ្នានៃកាលវិភាគ Cron",
  ov: [
    "Gives every job a duration and finds the times when two jobs would run at the same time, with the longest pile-up.",
    "ផ្តល់រយៈពេលដល់ការងារនីមួយៗ ហើយរកពេលដែលការងារពីរនឹងដំណើរការក្នុងពេលតែមួយ ជាមួយការកកស្ទះវែងបំផុត។",
  ],
  use: ["Use it to decide whether two jobs need a lock or a different time.", "ប្រើដើម្បីសម្រេចថាតើការងារពីរត្រូវការ lock ឬពេលផ្សេង។"],
  limit: limitWith(
    "Durations are the values you give (name: expression | minutes), not measured. A slow day will overlap more than this shows.",
    "រយៈពេលជាតម្លៃដែលអ្នកផ្តល់ (name: expression | minutes) មិនមែនបានវាស់ទេ។ ថ្ងៃយឺតនឹងត្រួតគ្នាច្រើនជាងដែលបង្ហាញនេះ។",
  ),
  input: true,
  options: [
    inputD(["One job per line: name: expression | minutes", "មួយការងារក្នុងមួយបន្ទាត់៖ name: expression | minutes"]),
    DIALECT,
    ZONE,
    FROM,
    DAYS(3, 31),
  ],
  samples: [
    S({ input: "backup: 0 2 * * * | 90\nreport: 30 2 * * * | 20" }),
    S({ input: "a: */10 * * * * | 4\nb: */15 * * * * | 8", days: 1 }),
  ],
  related: ["cron-schedule-overlap-visualizer", "cron-concurrent-execution-simulator", "cron-job-lock-generator"],
  refs: REFS,
  run: (o, text) => {
    const ls = lines(text, 20, true);
    const w = win(o, o.int("days", 3, 1, 31), false, undefined, "* * * * *");
    const spans: { name: string; s: number; e: number }[] = [];
    for (const l of ls) {
      const m = /^(?:([A-Za-z0-9_.-]{1,40})\s*:\s*)?(.+?)\s*\|\s*(\d{1,5})\s*$/.exec(l.trim());
      if (!m) return invalid("each line must look like name: expression | minutes");
      const dur = Number(m[3]) * 60000;
      for (const r of runsOf({ ...w, cron: cronOf(m[2], mark(o)) }, 1000).runs)
        spans.push({ name: m[1] ?? m[2], s: r.utc, e: r.utc + dur });
    }
    spans.sort((a, b) => a.s - b.s);
    const hits: (string | number)[][] = [];
    let peak = 0;
    for (let i = 0; i < spans.length && hits.length < 300; i += 1) {
      let k = 0;
      for (let j = i + 1; j < spans.length && spans[j].s < spans[i].e; j += 1) {
        if (spans[j].name !== spans[i].name && hits.length < 300)
          hits.push([
            isoZ(spans[j].s),
            `${spans[i].name} (since ${isoZ(spans[i].s)})`,
            spans[j].name,
            `${Math.round((Math.min(spans[i].e, spans[j].e) - spans[j].s) / 60000)} min`,
          ]);
        k += 1;
      }
      peak = Math.max(peak, k + 1);
    }
    const names = [...new Set(spans.map((s) => s.name))];
    return viz(
      page(
        T("Schedule conflict simulation", "ការក្លែងធ្វើការប៉ះគ្នា"),
        [
          `${hits.length} ${T("overlaps found", "ការត្រួតគ្នាដែលរកឃើញ")}; ${T("largest group running together", "ក្រុមធំបំផុតដែលដំណើរការជាមួយគ្នា")}: ${peak}`,
        ],
        laneChart(
          T("Jobs with duration", "ការងារជាមួយរយៈពេល"),
          w.from,
          w.to,
          names.map((n) => ({ label: n, spans: spans.filter((s) => s.name === n).map((s) => [s.s, s.e] as [number, number]) })),
          w.zone,
        ),
        ["when the second starts (UTC)", "already running", "starting", "overlap"],
        hits,
      ),
      "cron-conflicts",
      { overlaps: hits.length },
    );
  },
});

// ------------------------------------------------------------------------------------------------- scenario testers
const zoneSim = tool({
  kh: "កម្មវិធីក្លែងធ្វើល្វែងម៉ោងនៃ Cron",
  ov: [
    "Shows the same schedule in several zones side by side: the next runs as local time in each zone and in UTC.",
    "បង្ហាញកាលវិភាគដូចគ្នាក្នុងល្វែងម៉ោងច្រើនទន្ទឹមគ្នា៖ ការដំណើរការបន្ទាប់ជាម៉ោងមូលដ្ឋានក្នុងល្វែងម៉ោងនីមួយៗ និងក្នុង UTC។",
  ],
  use: ["Use it to pick a time that works for teams in several countries.", "ប្រើដើម្បីជ្រើសពេលដែលស័ក្តិសមសម្រាប់ក្រុមនៅប្រទេសច្រើន។"],
  limit: limitWith(
    "Reads the expression in the first zone and converts each run to the others; if the daemon would run the schedule in each zone separately, use the time zone error analyzer.",
    "អានកន្សោមក្នុងល្វែងម៉ោងទីមួយ ហើយបម្លែងការដំណើរការនីមួយៗទៅល្វែងផ្សេង៖ បើ daemon ដំណើរការកាលវិភាគក្នុងល្វែងនីមួយៗដោយឡែក ប្រើឧបករណ៍វិភាគកំហុសល្វែងម៉ោង។",
  ),
  options: [
    txt("schedule", "0 9 * * 1-5", ["The cron expression.", "កន្សោម cron។"]),
    DIALECT,
    txt("zones", "America/New_York, Europe/London, Asia/Phnom_Penh", [
      "Zones to compare, comma separated; the first one is where the expression is read.",
      "ល្វែងម៉ោងដែលត្រូវប្រៀបធៀប បំបែកដោយក្បៀស៖ ទីមួយជាកន្លែងអានកន្សោម។",
    ]),
    FROM,
    num("count", 5, ["Runs to show.", "ចំនួនការដំណើរការ។"], 1, 50),
  ],
  samples: [S({}), S({ schedule: "30 23 * * *", zones: "UTC, Asia/Tokyo", count: 3 })],
  related: ["cron-time-zone-error-analyzer", "cron-daylight-saving-time-simulator", "cron-execution-time-mismatch-analyzer"],
  refs: REFS,
  run: (o) => {
    const zs = (o.str("zones", "") ?? "")
      .split(",")
      .map((z) => z.trim())
      .filter(Boolean);
    if (zs.length < 1 || zs.length > 8) invalid("give 1 to 8 time zones");
    const zones = zs.map((z) => zoneOf(z));
    const w = win({ ...o, str: (n: string, d?: string | null) => (n === "scheduleZone" ? zs[0] : o.str(n, d)) } as typeof o, 1);
    const runs = runsAfter(w.cron, w.from, o.int("count", 5, 1, 50), zones[0]);
    const head = ["#", "UTC", ...zones.map((z) => z.id)];
    const rows = runs.map((r, i) => [
      i + 1,
      isoZ(r.utc),
      ...zones.map((z) => {
        const d = new Date(r.utc + z.offsetAt(r.utc));
        return `${d.getUTCFullYear()}-${two(d.getUTCMonth() + 1)}-${two(d.getUTCDate())} ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`;
      }),
    ]);
    return viz(
      page(T("Time zone simulation", "ការក្លែងធ្វើល្វែងម៉ោង"), [`${w.expr}, ${T("read in", "អានក្នុង")} ${zones[0].id}`], "", head, rows),
      "cron-zones",
      { zones: zones.length },
    );
  },
});

const dstSim = tool({
  kh: "កម្មវិធីក្លែងធ្វើម៉ោងរដូវក្តៅនៃ Cron",
  ov: [
    "Walks one clock change of a zone (spring forward and fall back) and shows what the schedule does on each of the nearby days, run by run.",
    "ដើរតាមការប្តូរនាឡិកាមួយនៃល្វែងម៉ោង (ទៅមុខនិងថយក្រោយ) ហើយបង្ហាញអ្វីដែលកាលវិភាគធ្វើក្នុងថ្ងៃជិតខាងម្តងមួយការដំណើរការ។",
  ],
  use: ["Use it to see whether a 02:30 job is skipped or runs twice.", "ប្រើដើម្បីមើលថាការងារម៉ោង 02:30 ត្រូវបានរំលង ឬដំណើរការពីរដង។"],
  limit: limitWith(
    "Covers the next two clock changes of the zone after the start date; zones without DST show none. The flags describe the engine's convention, not every daemon's.",
    "គ្របដណ្តប់ការប្តូរនាឡិកាពីរបន្ទាប់នៃល្វែងម៉ោងក្រោយកាលបរិច្ឆេទចាប់ផ្តើម៖ ល្វែងម៉ោងគ្មាន DST មិនបង្ហាញអ្វីទេ។ ទង់ពិពណ៌នាអំពីអនុសញ្ញារបស់ម៉ាស៊ីន មិនមែនរបស់គ្រប់ daemon ទេ។",
  ),
  options: [...SCHED_OPTS.slice(0, 2), txt("scheduleZone", "America/New_York", ["Zone with daylight saving.", "ល្វែងម៉ោងដែលមាន DST។"]), FROM],
  samples: [S({ schedule: "30 2 * * *" }), S({ schedule: "0 1-4 * * *", scheduleZone: "Europe/Berlin", from: "2026-10-20T00:00:00Z" })],
  related: ["cron-daylight-saving-time-error-analyzer", "cron-time-zone-simulator", "cron-schedule-calendar"],
  refs: REFS,
  run: (o) => {
    const w = win(o, 366);
    const trans = w.zone.transitionsIn(w.from, w.to).slice(0, 2);
    if (trans.length === 0)
      return out(
        `${T("No clock change in the next year for", "គ្មានការប្តូរនាឡិកាក្នុងឆ្នាំបន្ទាប់សម្រាប់")} ${w.zone.id}`,
        "cron-dst-sim.html",
        {},
        "text/html",
      );
    const rows: (string | number)[][] = [];
    for (const tr of trans) {
      const day = dayStart(w.zone, tr.at);
      for (let d = -1; d <= 1; d += 1) {
        const a = addDays(w.zone, day, d);
        for (const r of runsOf({ ...w, from: a, to: addDays(w.zone, day, d + 1) }, 200).runs)
          rows.push([
            T(tr.after > tr.before ? "spring forward" : "fall back", tr.after > tr.before ? "ទៅមុខ" : "ថយក្រោយ"),
            r.local,
            isoZ(r.utc),
            r.offset,
            r.flags.join(", ") || "-",
          ]);
      }
    }
    return viz(
      page(
        T("Daylight saving time simulation", "ការក្លែងធ្វើម៉ោងរដូវក្តៅ"),
        [`${w.expr} (${w.zone.id}): ${trans.length} ${T("clock changes", "ការប្តូរនាឡិកា")}`],
        "",
        ["change", "local", "UTC", "offset", "flag"],
        rows,
      ),
      "cron-dst-sim",
      { changes: trans.length },
    );
  },
});

const yearTester = (kind: "leap" | "end" | "biz") => {
  const meta = {
    leap: {
      kh: "កម្មវិធីសាកល្បងកាលវិភាគឆ្នាំបន្ថែម Cron",
      ovEn: "Tests what the schedule does around 29 February in a leap year and in a normal year.",
      ovKh: "សាកល្បងអ្វីដែលកាលវិភាគធ្វើជុំវិញថ្ងៃទី 29 កុម្ភៈក្នុងឆ្នាំបន្ថែម និងឆ្នាំធម្មតា។",
      sample: "0 6 29 2 *",
      slug: "leap",
    },
    end: {
      kh: "កម្មវិធីសាកល្បងកាលវិភាគចុងខែ Cron",
      ovEn: "Tests the last days of every month in a year: does the schedule fire on the 28th to 31st where you expect?",
      ovKh: "សាកល្បងថ្ងៃចុងក្រោយនៃគ្រប់ខែក្នុងមួយឆ្នាំ៖ តើកាលវិភាគបាញ់នៅថ្ងៃទី 28 ដល់ 31 ដូចដែលអ្នករំពឹងឬ?",
      sample: "0 23 28-31 * *",
      slug: "end",
    },
    biz: {
      kh: "កម្មវិធីសាកល្បងកាលវិភាគថ្ងៃធ្វើការ Cron",
      ovEn: "Lists the weekdays and weekends the schedule fires on over a month, so you can check a business-day rule.",
      ovKh: "រាយថ្ងៃធ្វើការ និងចុងសប្តាហ៍ដែលកាលវិភាគបាញ់ក្នុងមួយខែ ដើម្បីអ្នកអាចពិនិត្យច្បាប់ថ្ងៃធ្វើការ។",
      sample: "0 9 * * 1-5",
      slug: "biz",
    },
  }[kind];
  return tool({
    kh: meta.kh,
    ov: [meta.ovEn, meta.ovKh],
    use: ["Use it to catch the surprising date before production does.", "ប្រើដើម្បីចាប់កាលបរិច្ឆេទដែលភ្ញាក់ផ្អើលមុនផលិតកម្មធ្វើ។"],
    limit: limitWith(
      kind === "biz"
        ? "Cron does not know public holidays: a weekday schedule also fires on holidays."
        : "Cron fields combine in a dialect-specific way (day-of-month and day-of-week are OR-ed in Vixie cron).",
      kind === "biz"
        ? "cron មិនស្គាល់ថ្ងៃឈប់សម្រាកសាធារណៈទេ៖ កាលវិភាគថ្ងៃធ្វើការក៏បាញ់នៅថ្ងៃឈប់សម្រាកដែរ។"
        : "វាលរបស់ cron ផ្សំគ្នាតាម dialect៖ ថ្ងៃក្នុងខែ និងថ្ងៃក្នុងសប្តាហ៍ត្រូវបាន OR នៅក្នុង Vixie cron។",
    ),
    options: [
      txt("schedule", meta.sample, ["The cron expression.", "កន្សោម cron។"]),
      DIALECT,
      ZONE,
      txt("year", "2028", ["Year to test (leap years: 2024, 2028 ...).", "ឆ្នាំដែលត្រូវសាកល្បង (ឆ្នាំបន្ថែម៖ 2024, 2028 ...)។"]),
      txt("month", "2", ["Month number 1-12 (month end and business day testers).", "លេខខែ 1-12 (កម្មវិធីសាកល្បងចុងខែ និងថ្ងៃធ្វើការ)។"]),
    ],
    samples: [
      { schedule: meta.sample, year: "2028", month: "2" },
      {
        schedule: kind === "biz" ? "30 8 * * 1,3,5" : kind === "end" ? "0 0 0 L * ?" : "0 0 29 2 *",
        dialect: kind === "end" ? "quartz" : "unix",
        year: "2027",
        month: "2",
      },
    ],
    related: ["cron-schedule-calendar", "cron-boundary-date-tester", "cron-expression-test-case-generator"],
    refs: REFS,
    run: (o) => {
      const y = Number((o.str("year", "") ?? "").trim());
      const mo = Number((o.str("month", "") ?? "").trim());
      if (!Number.isInteger(y) || y < 1971 || y > 2200) invalid("year must be between 1971 and 2200");
      if (kind !== "leap" && (!Number.isInteger(mo) || mo < 1 || mo > 12)) invalid("month must be 1 to 12");
      const w = win(o, 1, false, 0);
      const rows: (string | number)[][] = [];
      const months = kind === "leap" ? [2] : kind === "end" ? Array.from({ length: 12 }, (_, i) => i + 1) : [mo];
      const years = kind === "leap" ? [y, y + 1] : [y];
      for (const yy of years)
        for (const m of months) {
          const dim = new Date(Date.UTC(yy, m, 0)).getUTCDate();
          const from = kind === "end" ? dim - 3 : 1;
          for (let d = from; d <= dim; d += 1) {
            const a = dayStart(w.zone, Date.UTC(yy, m - 1, d, 12) - w.zone.offsetAt(Date.UTC(yy, m - 1, d, 12)));
            const c = countIn(w, a, addDays(w.zone, a, 1));
            const dow = new Date(Date.UTC(yy, m - 1, d)).getUTCDay();
            if (kind === "leap" ? d >= 27 : true)
              rows.push([
                `${yy}-${two(m)}-${two(d)}`,
                dowName(dow),
                c,
                kind === "biz"
                  ? dow === 0 || dow === 6
                    ? T("weekend", "ចុងសប្តាហ៍")
                    : T("weekday", "ថ្ងៃធ្វើការ")
                  : d === dim
                    ? T("last day", "ថ្ងៃចុងក្រោយ")
                    : "",
              ]);
          }
        }
      return viz(
        page(
          T(`Schedule test: ${kind === "leap" ? "leap year" : kind === "end" ? "month end" : "business days"}`, meta.kh),
          [
            `${w.expr} (${w.zone.id})`,
            `${rows.filter((r) => Number(r[2]) > 0).length} ${T("days with runs in the table", "ថ្ងៃមានការដំណើរការក្នុងតារាង")}`,
          ],
          "",
          ["date", "weekday", "runs", "note"],
          rows,
        ),
        `cron-${meta.slug}-test`,
        {},
      );
    },
  });
};

const testCases = tool({
  kh: "កម្មវិធីបង្កើតករណីសាកល្បងសម្រាប់កន្សោម Cron",
  ov: [
    "Builds a table of test cases for an expression from its own runs: instants that must match and nearby minutes that must not, ready for a unit test.",
    "បង្កើតតារាងករណីសាកល្បងសម្រាប់កន្សោមពីការដំណើរការរបស់វា៖ ពេលដែលត្រូវត្រូវគ្នា និងនាទីជិតខាងដែលមិនត្រូវ ត្រៀមសម្រាប់ unit test។",
  ],
  use: ["Use it to pin the meaning of a schedule in your own test suite.", "ប្រើដើម្បីជាប់ន័យនៃកាលវិភាគក្នុងបណ្តុំសាកល្បងរបស់អ្នក។"],
  limit: limitWith(
    "The cases are computed by the same engine, so they pin a behaviour but do not prove the engine matches your daemon.",
    "ករណីត្រូវបានគណនាដោយម៉ាស៊ីនដូចគ្នា ដូច្នេះវាជាប់អាកប្បកិរិយា ប៉ុន្តែមិនបញ្ជាក់ថាម៉ាស៊ីនត្រូវនឹង daemon របស់អ្នកទេ។",
  ),
  options: [...SCHED_OPTS, num("count", 5, ["Matching instants.", "ពេលត្រូវគ្នា។"], 1, 50), selFmt()],
  samples: [S({ schedule: "30 2 * * 1-5" }), S({ schedule: "*/20 * * * *", format: "json", count: 3 })],
  related: ["cron-boundary-date-tester", "cron-schedule-dry-run-simulator", "cron-schedule-to-json"],
  refs: REFS,
  run: (o) => {
    const w = win(o, 1);
    const runs = runsAfter(w.cron, w.from, o.int("count", 5, 1, 50), w.zone);
    const cases = runs.flatMap((r) => [
      { at: isoZ(r.utc), local: r.local, matches: true },
      { at: isoZ(r.utc - 60000), local: "", matches: runsAfter(w.cron, r.utc - 120000, 1, w.zone)[0]?.utc === r.utc - 60000 },
    ]);
    const fmt = o.str("format", "table");
    if (fmt === "json")
      return out(JSON.stringify({ schedule: w.expr, zone: w.zone.id, cases }, null, 2), "cron-test-cases.json", {}, "application/json");
    return viz(
      page(
        T("Test cases", "ករណីសាកល្បង"),
        [`${w.expr} (${w.zone.id})`],
        "",
        ["instant (UTC)", "local", "must match"],
        cases.map((c) => [c.at, c.local, c.matches ? "yes" : "no"]),
      ),
      "cron-test-cases",
      {},
    );
  },
});
function selFmt() {
  return selD("format", ["table", "json"], "table", ["Output format.", "ទម្រង់លទ្ធផល។"]);
}

const boundary = tool({
  kh: "កម្មវិធីសាកល្បងកាលបរិច្ឆេទព្រំដែនរបស់ Cron",
  ov: [
    "Checks a list of risky dates (new year, 29 February, month ends, DST changes) against a schedule and says how many runs each day has.",
    "ពិនិត្យបញ្ជីកាលបរិច្ឆេទប្រថុយ (ឆ្នាំថ្មី 29 កុម្ភៈ ចុងខែ ការប្តូរ DST) ធៀបនឹងកាលវិភាគ ហើយប្រាប់ថាថ្ងៃនីមួយៗមានការដំណើរការប៉ុន្មាន។",
  ],
  use: ["Use it as a last check before deploying a schedule.", "ប្រើជាការពិនិត្យចុងក្រោយមុនដាក់ពង្រាយកាលវិភាគ។"],
  limit: limitWith(
    "You may add your own dates (YYYY-MM-DD, one per line, up to 50); the list does not know your country's holidays.",
    "អ្នកអាចបន្ថែមកាលបរិច្ឆេទផ្ទាល់ខ្លួន (YYYY-MM-DD មួយក្នុងមួយបន្ទាត់ រហូតដល់ 50)៖ បញ្ជីមិនស្គាល់ថ្ងៃឈប់សម្រាករបស់ប្រទេសអ្នកទេ។",
  ),
  input: true,
  options: [opt2(), ...SCHED_OPTS.slice(0, 3)],
  samples: [
    { input: "2026-12-31\n2028-02-29\n2026-03-08", schedule: "30 2 * * *", scheduleZone: "America/New_York" },
    { input: "", schedule: "0 0 1 1 *" },
  ],
  related: ["cron-expression-test-case-generator", "cron-leap-year-schedule-tester", "cron-month-end-schedule-tester"],
  refs: REFS,
  run: (o, text) => {
    const w = win(o, 1, false, 0);
    const dates = text.trim()
      ? lines(text, 50, false).map((l) => l.trim())
      : ["2026-12-31", "2027-01-01", "2028-02-29", "2027-02-28", "2027-03-31"];
    const rows = dates.map((d) => {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
      if (!m) return invalid(`"${d.slice(0, 20)}" is not YYYY-MM-DD`);
      const t = Date.UTC(+m[1], +m[2] - 1, +m[3], 12);
      if (new Date(t).getUTCDate() !== +m[3]) return invalid(`${d} is not a real date`);
      const a = dayStart(w.zone, t - w.zone.offsetAt(t));
      const e = addDays(w.zone, a, 1);
      return [d, dowName(new Date(t).getUTCDay()), countIn(w, a, e), `${Math.round((e - a) / 3_600_000)} h`];
    });
    return viz(
      page(T("Boundary dates", "កាលបរិច្ឆេទព្រំដែន"), [`${w.expr} (${w.zone.id})`], "", ["date", "weekday", "runs", "day length"], rows),
      "cron-boundary",
      { dates: rows.length },
    );
  },
});
function opt2() {
  return opt(
    "input",
    "textarea",
    ["Dates to test, one per line (empty = a default list).", "កាលបរិច្ឆេទដែលត្រូវសាកល្បង មួយក្នុងមួយបន្ទាត់ (ទទេ = បញ្ជីលំនាំដើម)។"],
    { required: false },
  );
}

void bool;
void esc;
void heatGrid;
void localParts;
void parseWhen;
void now;
void table;
void bilingual;
void tryCron;
void DIALECT_IDS;
void DAY;

export const visualizationMore: Record<string, CronTool> = {
  "cron-multiple-job-timeline": multiTimeline,
  "cron-schedule-overlap-visualizer": overlap,
  "cron-schedule-comparison": compare,
  "cron-schedule-conflict-simulator": conflict,
  "cron-time-zone-simulator": zoneSim,
  "cron-daylight-saving-time-simulator": dstSim,
  "cron-leap-year-schedule-tester": yearTester("leap"),
  "cron-month-end-schedule-tester": yearTester("end"),
  "cron-business-day-schedule-tester": yearTester("biz"),
  "cron-expression-test-case-generator": testCases,
  "cron-boundary-date-tester": boundary,
};
