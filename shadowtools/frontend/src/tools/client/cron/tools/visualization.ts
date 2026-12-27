/* Cron visualization, part 1: playground, simulator, calendar, timeline, day/week/month/year views, heatmap and frequency chart. */
import type { CronTool } from "../core/spec";
import { bool, num, selD, tool, txt } from "../core/c-kit";
import { explainCron } from "../core/cron-explain";
import { bilingual, isoZ } from "../core/c-log";
import {
  DAY,
  DAYS,
  invalid,
  SCHED_OPTS,
  addDays,
  barChart,
  countIn,
  dayStart,
  dowName,
  esc,
  heatGrid,
  htmlTable,
  laneChart,
  limitWith,
  localParts,
  monName,
  page,
  runsOf,
  svgDoc,
  svgLine,
  svgRect,
  svgText,
  shade,
  viz,
  win,
  T,
  ZONE,
  SCHEDULE,
  DIALECT,
} from "../core/c-viz";
import { visualizationMore } from "./visualization-b";
import { visualizationTest } from "./visualization-c";

const REFS = ["man-crontab-5", "iana-tz"];
const S = (e: Record<string, string | number | boolean> = {}) => ({ from: "2026-01-15T00:00:00Z", ...e });
const two = (n: number) => String(n).padStart(2, "0");

const playground = tool({
  kh: "កន្លែងសាកល្បងកន្សោម Cron",
  ov: [
    "Type an expression and see it explained in words, its fields, the next runs with local and UTC time and a 24 hour strip of when it fires.",
    "វាយកន្សោម ហើយមើលវាត្រូវបានពន្យល់ជាពាក្យ វាលរបស់វា ការដំណើរការបន្ទាប់ជាមួយម៉ោងមូលដ្ឋាន និង UTC និងឆ្នូត 24 ម៉ោងនៃពេលដែលវាបាញ់។",
  ],
  use: ["Use it to check an expression before it goes into a crontab.", "ប្រើដើម្បីពិនិត្យកន្សោមមុនវាចូល crontab។"],
  limit: limitWith(
    "The explanation is a reading of the expression, not a guarantee of how your daemon behaves.",
    "ការពន្យល់ជាការអានកន្សោម មិនមែនការធានាអំពីរបៀបដែល daemon របស់អ្នកដំណើរការទេ។",
  ),
  options: [...SCHED_OPTS, num("count", 10, ["Number of next runs to list.", "ចំនួនការដំណើរការបន្ទាប់ដែលត្រូវរាយ។"], 1, 100)],
  samples: [S({ schedule: "30 2 * * 1-5", scheduleZone: "Asia/Phnom_Penh" }), { schedule: "*/20 * * * *", count: 5 }],
  related: ["cron-schedule-simulator", "cron-schedule-timeline", "cron-daily-schedule-visualizer"],
  refs: REFS,
  run: (o) => {
    const w = win(o, 1);
    const n = o.int("count", 10, 1, 100);
    const { runs } = runsOf({ ...w, to: w.from + 400 * DAY }, n);
    const day = runsOf({ ...w, from: dayStart(w.zone, w.from), to: dayStart(w.zone, w.from) + DAY }, 1000);
    const x0 = dayStart(w.zone, w.from);
    let b = svgText(10, 14, `24 h (${w.zone.id})`, 12);
    for (let h = 0; h <= 24; h += 3) b += svgLine(10 + h * 30, 24, 10 + h * 30, 58) + svgText(10 + h * 30, 72, two(h), 10, "middle");
    b += svgRect(10, 30, 720, 22, "#f3f4f6");
    for (const r of day.runs) b += svgRect(10 + ((r.utc - x0) / DAY) * 720, 30, 1.5, 22, "#2563eb");
    const ex = explainCron(w.cron);
    return viz(
      page(
        T("Cron expression playground", "កន្លែងសាកល្បងកន្សោម Cron"),
        [
          `${w.expr}`,
          T(ex[0], ex[1]),
          `${T("Runs on the first local day", "ការដំណើរការក្នុងថ្ងៃមូលដ្ឋានដំបូង")}: ${day.runs.length}${day.truncated ? "+" : ""}`,
        ],
        svgDoc(
          750,
          84,
          T("Runs in one day", "ការដំណើរការក្នុងមួយថ្ងៃ"),
          `${w.expr} fires ${day.runs.length} times between 00:00 and 24:00 ${w.zone.id}.`,
          b,
        ),
        ["#", `local (${w.zone.id})`, "UTC", "offset"],
        runs.map((r, i) => [i + 1, r.local, isoZ(r.utc), r.offset]),
      ),
      "cron-playground",
      { runs: runs.length },
    );
  },
});

const simulator = tool({
  kh: "កម្មវិធីក្លែងធ្វើកាលវិភាគ Cron",
  ov: [
    "Simulates a schedule over a number of days: every run with its local time, the number of runs per day as a bar chart and the longest and shortest gap between runs.",
    "ក្លែងធ្វើកាលវិភាគក្នុងចំនួនថ្ងៃ៖ ការដំណើរការនីមួយៗជាមួយម៉ោងមូលដ្ឋាន ចំនួនការដំណើរការក្នុងមួយថ្ងៃជាក្រាហ្វិកបារ និងគម្លាតវែងបំផុត និងខ្លីបំផុតរវាងការដំណើរការ។",
  ],
  use: [
    "Use it to see what a schedule really does over a week or a month before you rely on it.",
    "ប្រើដើម្បីមើលអ្វីដែលកាលវិភាគធ្វើជាក់ស្តែងក្នុងមួយសប្តាហ៍ ឬមួយខែ មុនអ្នកពឹងលើវា។",
  ],
  limit: limitWith(
    "Lists at most 1,000 runs; the per-day counts always cover the whole window.",
    "រាយយ៉ាងច្រើន 1,000 ដង៖ ចំនួនក្នុងមួយថ្ងៃគ្របដណ្តប់បង្អួចទាំងមូលជានិច្ច។",
  ),
  options: [...SCHED_OPTS, DAYS(14, 90)],
  samples: [S({ schedule: "0 */6 * * *", days: 7 }), { schedule: "15 8 * * 1-5", scheduleZone: "Asia/Phnom_Penh", days: 14 }],
  related: ["cron-expression-playground", "cron-schedule-calendar", "cron-schedule-frequency-chart"],
  refs: REFS,
  run: (o) => {
    const days = o.int("days", 14, 1, 90);
    const w = win(o, days, true);
    const { runs, truncated } = runsOf(w);
    const per: number[] = [];
    const labels: string[] = [];
    for (let i = 0; i < days; i += 1) {
      const a = addDays(w.zone, w.from, i);
      const p = localParts(a, w.zone);
      labels.push(`${p.mo}/${p.d}`);
      per.push(countIn(w, a, addDays(w.zone, w.from, i + 1)));
    }
    const gaps = runs.slice(1).map((r, i) => (r.utc - runs[i].utc) / 60000);
    return viz(
      page(
        T("Schedule simulation", "ការក្លែងធ្វើកាលវិភាគ"),
        [
          `${w.expr} (${w.zone.id})`,
          `${T("Runs in window", "ការដំណើរការក្នុងបង្អួច")}: ${per.reduce((a, b) => a + b, 0)}; ${T("shortest gap", "គម្លាតខ្លីបំផុត")}: ${gaps.length ? Math.min(...gaps) : "-"} min; ${T("longest gap", "គម្លាតវែងបំផុត")}: ${gaps.length ? Math.max(...gaps) : "-"} min`,
        ],
        barChart(T("Runs per day", "ការដំណើរការក្នុងមួយថ្ងៃ"), labels, per),
        ["#", `local (${w.zone.id})`, "UTC"],
        runs.map((r, i) => [i + 1, r.local, isoZ(r.utc)]),
        truncated ? [T("Only the first 1,000 runs are listed.", "រាយតែ 1,000 ដំបូងប៉ុណ្ណោះ។")] : [],
      ),
      "cron-simulation",
      { runs: runs.length },
    );
  },
});

const calendar = tool({
  kh: "ប្រតិទិនកាលវិភាគ Cron",
  ov: [
    "Draws one month as a calendar: each day shows how many times the schedule runs, darker for more, with the weekday and the number as text.",
    "គូរមួយខែជាប្រតិទិន៖ ថ្ងៃនីមួយៗបង្ហាញចំនួនដងដែលកាលវិភាគដំណើរការ ងងឹតជាងសម្រាប់ច្រើនជាង ជាមួយថ្ងៃក្នុងសប្តាហ៍ និងលេខជាអត្ថបទ។",
  ],
  use: ["Use it for month-end, weekday and holiday style schedules.", "ប្រើសម្រាប់កាលវិភាគបែបចុងខែ ថ្ងៃធ្វើការ និងថ្ងៃឈប់សម្រាក។"],
  limit: limitWith(
    "Holidays are not known to cron: a calendar shows what the expression does, not which days are working days.",
    "cron មិនស្គាល់ថ្ងៃឈប់សម្រាកទេ៖ ប្រតិទិនបង្ហាញអ្វីដែលកន្សោមធ្វើ មិនមែនថ្ងៃណាជាថ្ងៃធ្វើការទេ។",
  ),
  options: [SCHEDULE, DIALECT, ZONE, txt("month", "2026-02", ["Month as YYYY-MM.", "ខែជា YYYY-MM។"])],
  samples: [
    { schedule: "0 0 9 L * ?", dialect: "quartz", month: "2026-02" },
    { schedule: "30 7 * * 1-5", month: "2026-03", scheduleZone: "Asia/Phnom_Penh" },
  ],
  related: ["cron-monthly-schedule-visualizer", "cron-month-end-schedule-tester", "cron-business-day-schedule-tester"],
  refs: REFS,
  run: (o) => {
    const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec((o.str("month", "") ?? "").trim());
    if (!m) return invalid("month must look like 2026-02");
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const w0 = win(o, 1, false, 0);
    const first = Date.UTC(y, mo - 1, 1);
    const dim = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    const startDow = new Date(first).getUTCDay();
    const counts: number[] = [];
    for (let d = 1; d <= dim; d += 1) {
      const a = localStart(w0.zone, y, mo, d);
      const b = localStart(w0.zone, y, mo, d + 1);
      counts.push(countIn(w0, a, b));
    }
    const cell = 64;
    let b = svgText(8, 16, `${monName(mo - 1)} ${y} (${w0.zone.id})`, 13);
    for (let i = 0; i < 7; i += 1) b += svgText(8 + i * cell + cell / 2, 36, dowName(i), 10, "middle");
    const max = Math.max(1, ...counts);
    counts.forEach((c, i) => {
      const pos = startDow + i;
      const x = 8 + (pos % 7) * cell;
      const yy = 42 + Math.floor(pos / 7) * 46;
      b +=
        `<rect x="${x}" y="${yy}" width="${cell - 3}" height="42" fill="${shade(c, max)}"><title>${esc(`${y}-${two(mo)}-${two(i + 1)}: ${c}`)}</title></rect>` +
        svgText(x + 4, yy + 12, String(i + 1), 9) +
        svgText(x + cell / 2, yy + 33, c ? String(c) : "-", 12, "middle");
    });
    const rows = Math.ceil((startDow + dim) / 7);
    return viz(
      page(
        T("Schedule calendar", "ប្រតិទិនកាលវិភាគ"),
        [`${w0.expr}: ${counts.reduce((a, c) => a + c, 0)} ${T("runs in the month", "ការដំណើរការក្នុងខែ")}`],
        svgDoc(8 + 7 * cell + 8, 48 + rows * 46, `Calendar ${y}-${two(mo)}`, `Runs per day of ${y}-${two(mo)} for ${w0.expr}.`, b),
        ["date", "weekday", "runs"],
        counts.map((c, i) => [`${y}-${two(mo)}-${two(i + 1)}`, dowName((startDow + i) % 7), c]),
      ),
      "cron-calendar",
      { days: dim },
    );
  },
});
function localStart(zone: import("../core/cron-zone").Zone, y: number, mo: number, d: number): number {
  return dayStart(zone, Date.UTC(y, mo - 1, d, 12) - zone.offsetAt(Date.UTC(y, mo - 1, d, 12)));
}

const timeline = tool({
  kh: "បន្ទាត់ពេលវេលាកាលវិភាគ Cron",
  ov: [
    "Puts the runs of a schedule on one time axis for a number of hours, so you can see clusters, gaps and the spacing at a glance.",
    "ដាក់ការដំណើរការនៃកាលវិភាគលើអ័ក្សពេលវេលាមួយសម្រាប់ចំនួនម៉ោង ដើម្បីឲ្យអ្នកមើលឃើញចង្កោម គម្លាត និងគម្លាតភ្លាមៗ។",
  ],
  use: ["Use it to see how dense a schedule is inside a day or a week.", "ប្រើដើម្បីមើលថាកាលវិភាគក្រាស់ប៉ុនណាក្នុងមួយថ្ងៃ ឬមួយសប្តាហ៍។"],
  limit: limitWith(
    "Draws at most 1,000 runs; every mark is a start, not a duration.",
    "គូរយ៉ាងច្រើន 1,000 ដង៖ ស្លាកនីមួយៗជាការចាប់ផ្តើម មិនមែនរយៈពេលទេ។",
  ),
  options: [...SCHED_OPTS, num("hours", 24, ["Window length in hours.", "ប្រវែងបង្អួចជាម៉ោង។"], 1, 720)],
  samples: [S({ schedule: "*/20 8-18 * * *", hours: 24 }), { schedule: "0 */4 * * *", hours: 72, scheduleZone: "Europe/Berlin" }],
  related: ["cron-daily-schedule-visualizer", "cron-multiple-job-timeline", "cron-schedule-simulator"],
  refs: REFS,
  run: (o) => {
    const w = win(o, 1);
    w.to = w.from + o.int("hours", 24, 1, 720) * 3_600_000;
    const { runs, truncated } = runsOf(w);
    return viz(
      page(
        T("Schedule timeline", "បន្ទាត់ពេលវេលាកាលវិភាគ"),
        [`${w.expr} (${w.zone.id}): ${runs.length}${truncated ? "+" : ""} ${T("runs", "ការដំណើរការ")}`],
        laneChart(
          w.expr,
          w.from,
          w.to,
          [{ label: "runs", spans: runs.map((r) => [r.utc, r.utc + Math.max(60_000, (w.to - w.from) / 400)] as [number, number]) }],
          w.zone,
        ),
        ["#", `local (${w.zone.id})`, "UTC"],
        runs.map((r, i) => [i + 1, r.local, isoZ(r.utc)]),
      ),
      "cron-timeline",
      { runs: runs.length },
    );
  },
});

type View = "day" | "week" | "month" | "year";
const viewTool = (v: View) => {
  const NAMES = {
    day: ["កម្មវិធីបង្ហាញកាលវិភាគ Cron ប្រចាំថ្ងៃ", "Daily"],
    week: ["កម្មវិធីបង្ហាញកាលវិភាគ Cron ប្រចាំសប្តាហ៍", "Weekly"],
    month: ["កម្មវិធីបង្ហាញកាលវិភាគ Cron ប្រចាំខែ", "Monthly"],
    year: ["កម្មវិធីបង្ហាញកាលវិភាគ Cron ប្រចាំឆ្នាំ", "Yearly"],
  }[v];
  const ovEn = {
    day: "Shows one local day as 24 hourly boxes: how many runs fall in each hour, with the exact minutes listed.",
    week: "Shows one week as a grid of 7 days by 24 hours with the number of runs in each cell.",
    month: "Shows one month as a day-by-hour grid (days down, hours across) so repeating patterns are easy to see.",
    year: "Shows one year as 12 months by up to 31 days, darker for more runs, and the total per month.",
  }[v];
  const ovKh = {
    day: "បង្ហាញមួយថ្ងៃមូលដ្ឋានជា 24 ប្រអប់ម៉ោង៖ ចំនួនការដំណើរការក្នុងម៉ោងនីមួយៗ ជាមួយនាទីពិតប្រាកដដែលបានរាយ។",
    week: "បង្ហាញមួយសប្តាហ៍ជាក្រឡា 7 ថ្ងៃ គុណ 24 ម៉ោង ជាមួយចំនួនការដំណើរការក្នុងក្រឡានីមួយៗ។",
    month: "បង្ហាញមួយខែជាក្រឡាថ្ងៃគុណម៉ោង (ថ្ងៃចុះក្រោម ម៉ោងឆ្លង) ដើម្បីឲ្យលំនាំដដែលមើលឃើញងាយ។",
    year: "បង្ហាញមួយឆ្នាំជា 12 ខែ គុណរហូតដល់ 31 ថ្ងៃ ងងឹតជាងសម្រាប់ការដំណើរការច្រើនជាង និងសរុបក្នុងមួយខែ។",
  }[v];
  return tool({
    kh: NAMES[0],
    ov: [ovEn, ovKh],
    use: ["Use it to check the shape of a schedule for that period.", "ប្រើដើម្បីពិនិត្យរូបរាងនៃកាលវិភាគសម្រាប់រយៈពេលនោះ។"],
    limit: limitWith(
      "Counts are exact for the whole period; the minute list of the daily view shows at most 100 runs.",
      "ចំនួនត្រឹមត្រូវសម្រាប់រយៈពេលទាំងមូល៖ បញ្ជីនាទីនៃទិដ្ឋភាពប្រចាំថ្ងៃបង្ហាញយ៉ាងច្រើន 100 ដង។",
    ),
    options: SCHED_OPTS,
    samples: [
      S({ schedule: v === "year" ? "0 6 1 * *" : "*/30 9-17 * * 1-5" }),
      { schedule: v === "year" ? "0 0 * * 0" : "5 */3 * * *", scheduleZone: "Asia/Phnom_Penh" },
    ],
    related: ["cron-execution-heatmap", "cron-schedule-calendar", "cron-schedule-frequency-chart"],
    refs: REFS,
    run: (o) => {
      const w = win(o, 1, true);
      const p0 = localParts(w.from, w.zone);
      if (v === "day") {
        const a = w.from;
        const e = addDays(w.zone, a, 1);
        const cnt = Array.from({ length: 24 }, (_, h) => countIn(w, a + h * 3_600_000, a + (h + 1) * 3_600_000));
        const { runs } = runsOf({ ...w, to: e }, 100);
        return viz(
          page(
            `${NAMES[1]}: ${p0.y}-${two(p0.mo)}-${two(p0.d)}`,
            [`${w.expr} (${w.zone.id}): ${cnt.reduce((x, y) => x + y, 0)} ${T("runs", "ការដំណើរការ")}`],
            barChart(
              T("Runs per hour", "ការដំណើរការក្នុងមួយម៉ោង"),
              cnt.map((_, h) => two(h)),
              cnt,
            ),
            ["hour", "runs", "minutes"],
            cnt.map((c, h) => [
              two(h),
              c,
              runs
                .filter((r) => localParts(r.utc, w.zone).h === h)
                .map((r) => two(localParts(r.utc, w.zone).mi))
                .join(" "),
            ]),
          ),
          "cron-daily",
          { runs: cnt.reduce((x, y) => x + y, 0) },
        );
      }
      if (v === "week") {
        const grid: number[][] = [];
        for (let d = 0; d < 7; d += 1) {
          const s = addDays(w.zone, w.from, d);
          grid.push(Array.from({ length: 24 }, (_, h) => countIn(w, s + h * 3_600_000, s + (h + 1) * 3_600_000)));
        }
        const rows = grid.map((r, d) => `${dowName(localParts(addDays(w.zone, w.from, d), w.zone).dow)}`);
        return viz(
          page(
            `${NAMES[1]}`,
            [`${w.expr} (${w.zone.id}), ${T("week starting", "សប្តាហ៍ចាប់ផ្តើម")} ${p0.y}-${two(p0.mo)}-${two(p0.d)}`],
            heatGrid(
              NAMES[1],
              rows,
              Array.from({ length: 24 }, (_, h) => two(h)),
              grid,
            ),
            ["day", ...Array.from({ length: 24 }, (_, h) => two(h))],
            grid.map((r, d) => [rows[d], ...r]),
          ),
          "cron-weekly",
          {},
        );
      }
      if (v === "month") {
        const dim = new Date(Date.UTC(p0.y, p0.mo, 0)).getUTCDate();
        const grid: number[][] = [];
        for (let d = 1; d <= dim; d += 1) {
          const s = localStart(w.zone, p0.y, p0.mo, d);
          grid.push(Array.from({ length: 24 }, (_, h) => countIn(w, s + h * 3_600_000, s + (h + 1) * 3_600_000)));
        }
        return viz(
          page(
            `${NAMES[1]}: ${p0.y}-${two(p0.mo)}`,
            [`${w.expr} (${w.zone.id}): ${grid.flat().reduce((a, b) => a + b, 0)} ${T("runs", "ការដំណើរការ")}`],
            heatGrid(
              `${p0.y}-${two(p0.mo)}`,
              grid.map((_, d) => String(d + 1)),
              Array.from({ length: 24 }, (_, h) => two(h)),
              grid,
              15,
            ),
            ["day", ...Array.from({ length: 24 }, (_, h) => two(h))],
            grid.map((r, d) => [d + 1, ...r]),
          ),
          "cron-monthly",
          {},
        );
      }
      const grid: number[][] = [];
      for (let m = 1; m <= 12; m += 1) {
        const dim = new Date(Date.UTC(p0.y, m, 0)).getUTCDate();
        grid.push(
          Array.from({ length: 31 }, (_, d) =>
            d < dim ? countIn(w, localStart(w.zone, p0.y, m, d + 1), localStart(w.zone, p0.y, m, d + 2)) : 0,
          ),
        );
      }
      return viz(
        page(
          `${NAMES[1]}: ${p0.y}`,
          [`${w.expr} (${w.zone.id}): ${grid.flat().reduce((a, b) => a + b, 0)} ${T("runs in the year", "ការដំណើរការក្នុងឆ្នាំ")}`],
          heatGrid(
            String(p0.y),
            Array.from({ length: 12 }, (_, m) => monName(m)),
            Array.from({ length: 31 }, (_, d) => String(d + 1)),
            grid,
            16,
          ),
          ["month", "runs", "days with runs"],
          grid.map((r, m) => [monName(m), r.reduce((a, b) => a + b, 0), r.filter((c) => c > 0).length]),
        ),
        "cron-yearly",
        {},
      );
    },
  });
};

const heatmap = tool({
  kh: "ផែនទីកម្តៅនៃការដំណើរការ Cron",
  ov: [
    "Counts the runs of the schedule by weekday and hour of day over a number of weeks and colours the grid, to show when the load concentrates.",
    "រាប់ការដំណើរការនៃកាលវិភាគតាមថ្ងៃក្នុងសប្តាហ៍ និងម៉ោងនៃថ្ងៃក្នុងចំនួនសប្តាហ៍ ហើយដាក់ពណ៌ក្រឡា ដើម្បីបង្ហាញពេលដែលបន្ទុកប្រមូលផ្តុំ។",
  ],
  use: ["Use it to place a new job where the machine is quiet.", "ប្រើដើម្បីដាក់ការងារថ្មីកន្លែងដែលម៉ាស៊ីនស្ងាត់។"],
  limit: limitWith(
    "Shows how often the schedule fires, not how heavy each run is. Hours follow the local clock of the zone, so a DST day has 23 or 25 hour cells in that week.",
    "បង្ហាញថាកាលវិភាគបាញ់ញឹកញាប់ប៉ុនណា មិនមែនថាការដំណើរការនីមួយៗធ្ងន់ប៉ុនណាទេ។ ម៉ោងតាមនាឡិកាមូលដ្ឋាននៃល្វែងម៉ោង ដូច្នេះថ្ងៃ DST មានក្រឡា 23 ឬ 25 ម៉ោងក្នុងសប្តាហ៍នោះ។",
  ),
  options: [...SCHED_OPTS, num("weeks", 4, ["Weeks to add up.", "ចំនួនសប្តាហ៍ដែលត្រូវបូក។"], 1, 12)],
  samples: [S({ schedule: "*/10 9-17 * * 1-5", weeks: 2 }), { schedule: "0 2 * * *", weeks: 4, scheduleZone: "Asia/Phnom_Penh" }],
  related: ["cron-weekly-schedule-visualizer", "cron-schedule-frequency-chart", "cron-schedule-overlap-visualizer"],
  refs: REFS,
  run: (o) => {
    const weeks = o.int("weeks", 4, 1, 12);
    const w = win(o, weeks * 7, true);
    const grid = Array.from({ length: 7 }, () => new Array<number>(24).fill(0));
    for (let d = 0; d < weeks * 7; d += 1) {
      const s = addDays(w.zone, w.from, d);
      const dow = localParts(s, w.zone).dow;
      for (let h = 0; h < 24; h += 1) grid[dow][h] += countIn(w, s + h * 3_600_000, s + (h + 1) * 3_600_000);
    }
    const rows = Array.from({ length: 7 }, (_, i) => dowName(i));
    return viz(
      page(
        T("Execution heatmap", "ផែនទីកម្តៅនៃការដំណើរការ"),
        [`${w.expr} (${w.zone.id}), ${weeks} ${T("weeks from", "សប្តាហ៍ពី")} ${isoZ(w.from)}`],
        heatGrid(
          T("Runs by weekday and hour", "ការដំណើរការតាមថ្ងៃ និងម៉ោង"),
          rows,
          Array.from({ length: 24 }, (_, h) => two(h)),
          grid,
        ),
        ["day", ...Array.from({ length: 24 }, (_, h) => two(h))],
        grid.map((r, d) => [rows[d], ...r]),
      ),
      "cron-heatmap",
      {},
    );
  },
});

const frequency = tool({
  kh: "តារាងប្រេកង់កាលវិភាគ Cron",
  ov: [
    "Charts how often a schedule fires per hour of day, per weekday and per month over a year, plus the total and the average gap.",
    "គូរតារាងថាកាលវិភាគបាញ់ញឹកញាប់ប៉ុនណាក្នុងមួយម៉ោងនៃថ្ងៃ ក្នុងមួយថ្ងៃសប្តាហ៍ និងក្នុងមួយខែក្នុងមួយឆ្នាំ បូកសរុប និងគម្លាតជាមធ្យម។",
  ],
  use: ["Use it to compare how busy two schedules are.", "ប្រើដើម្បីប្រៀបធៀបថាកាលវិភាគពីររវល់ប៉ុនណា។"],
  limit: limitWith(
    "Counts one year from the start date, exactly. The average gap is the year divided by the count, so a bursty schedule hides its bursts.",
    "រាប់មួយឆ្នាំពីកាលបរិច្ឆេទចាប់ផ្តើមឲ្យត្រឹមត្រូវ។ គម្លាតជាមធ្យមគឺឆ្នាំចែកនឹងចំនួន ដូច្នេះកាលវិភាគបែប burst លាក់ burst របស់វា។",
  ),
  options: SCHED_OPTS,
  samples: [S({ schedule: "0 */2 * * 1-5" }), { schedule: "15 4 1,15 * *", scheduleZone: "Asia/Phnom_Penh" }],
  related: ["cron-execution-heatmap", "cron-schedule-comparison", "cron-yearly-schedule-visualizer"],
  refs: REFS,
  run: (o) => {
    const w = win(o, 365, true);
    const byHour = new Array<number>(24).fill(0);
    const byDow = new Array<number>(7).fill(0);
    const byMon = new Array<number>(12).fill(0);
    let total = 0;
    for (let d = 0; d < 365; d += 1) {
      const s = addDays(w.zone, w.from, d);
      const e = addDays(w.zone, w.from, d + 1);
      const c = countIn(w, s, e);
      if (c === 0) continue;
      const p = localParts(s, w.zone);
      total += c;
      byDow[p.dow] += c;
      byMon[p.mo - 1] += c;
      for (let h = 0; h < 24; h += 1) byHour[h] += countIn(w, s + h * 3_600_000, s + (h + 1) * 3_600_000);
    }
    const svg =
      barChart(
        T("Runs per hour of day", "ការដំណើរការក្នុងមួយម៉ោង"),
        byHour.map((_, h) => two(h)),
        byHour,
      ) +
      barChart(
        T("Runs per weekday", "ការដំណើរការក្នុងមួយថ្ងៃ"),
        byDow.map((_, i) => dowName(i)),
        byDow,
      ) +
      barChart(
        T("Runs per month", "ការដំណើរការក្នុងមួយខែ"),
        byMon.map((_, i) => monName(i)),
        byMon,
      );
    return viz(
      page(
        T("Schedule frequency", "ប្រេកង់កាលវិភាគ"),
        [
          `${w.expr} (${w.zone.id}): ${total} ${T("runs in 365 days", "ការដំណើរការក្នុង 365 ថ្ងៃ")}${total ? `; ${T("average gap", "គម្លាតជាមធ្យម")} ${Math.round((365 * 1440) / total)} min` : ""}`,
        ],
        svg,
        ["kind", "values"],
        [
          ["hour 00-23", byHour.join(" ")],
          ["weekday Sun-Sat", byDow.join(" ")],
          ["month Jan-Dec", byMon.join(" ")],
        ],
      ),
      "cron-frequency",
      { total },
    );
  },
});

void bool;
void selD;
void htmlTable;
void bilingual;

export const visualizationTools: Record<string, CronTool> = {
  "cron-expression-playground": playground,
  "cron-schedule-simulator": simulator,
  "cron-schedule-calendar": calendar,
  "cron-schedule-timeline": timeline,
  "cron-daily-schedule-visualizer": viewTool("day"),
  "cron-weekly-schedule-visualizer": viewTool("week"),
  "cron-monthly-schedule-visualizer": viewTool("month"),
  "cron-yearly-schedule-visualizer": viewTool("year"),
  "cron-execution-heatmap": heatmap,
  "cron-schedule-frequency-chart": frequency,
  ...visualizationMore,
  ...visualizationTest,
};
