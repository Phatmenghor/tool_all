/* Cron visualization, part 3: behaviour simulators (dry run, misfire, retry, concurrency, duration) and exporters (CSV, JSON, Excel XML, iCalendar). */
import type { CronTool } from "../core/spec";
import { invalid, num, out, selD, tool, txt, shq } from "../core/c-kit";
import { isoZ } from "../core/c-log";
import { now } from "../core/clock";
import { parseWhen } from "../core/c-engine";
import { T, DAYS, esc, laneChart, limitWith, page, runsOf, viz, win, ZONE, DIALECT, FROM, SCHEDULE } from "../core/c-viz";

const REFS = ["man-crontab-5", "iana-tz", "rfc3339"];
const S = (e: Record<string, string | number | boolean> = {}) => ({ from: "2026-01-15T00:00:00Z", ...e });
const MIN = 60000;
const sel = (name: string, values: string[], def: string, d: [string, string]) => selD(name, values, def, d);

// ------------------------------------------------------------------------------------------------- simulators
const dryRun = tool({
  kh: "កម្មវិធីក្លែងធ្វើការដំណើរការសាកល្បងរបស់ Cron",
  ov: [
    "Shows what a crontab line would do over the next runs, in order: when it starts, the command and the user, without running anything.",
    "បង្ហាញអ្វីដែលបន្ទាត់ crontab នឹងធ្វើក្នុងការដំណើរការបន្ទាប់តាមលំដាប់៖ ពេលចាប់ផ្តើម ពាក្យបញ្ជា និងអ្នកប្រើ ដោយមិនដំណើរការអ្វីទាំងអស់។",
  ],
  use: ["Use it to read a schedule as a list of events before enabling it.", "ប្រើដើម្បីអានកាលវិភាគជាបញ្ជីព្រឹត្តិការណ៍មុនបើកវា។"],
  limit: limitWith(
    "The command is only displayed: nothing is executed, and % characters are shown as cron would treat them (newline and stdin).",
    "ពាក្យបញ្ជាត្រូវបានបង្ហាញតែប៉ុណ្ណោះ៖ គ្មានអ្វីត្រូវបានដំណើរការទេ ហើយតួអក្សរ % ត្រូវបានបង្ហាញដូចដែល cron ដោះស្រាយវា (បន្ទាត់ថ្មី និង stdin)។",
  ),
  options: [
    SCHEDULE,
    DIALECT,
    ZONE,
    FROM,
    txt("command", "/usr/local/bin/backup.sh --full", ["The command of the job (never run).", "ពាក្យបញ្ជារបស់ការងារ (មិនដែលដំណើរការ)។"]),
    txt("user", "root", ["User of the job.", "អ្នកប្រើនៃការងារ។"]),
    num("count", 8, ["Runs to list.", "ចំនួនការដំណើរការដែលត្រូវរាយ។"], 1, 100),
  ],
  samples: [S({}), S({ schedule: "0 3 * * 0", command: "tar czf /backup/a.tgz /data 2>&1 | logger -t bk", count: 3 })],
  related: ["cron-schedule-simulator", "cron-expression-test-case-generator", "cron-schedule-timeline"],
  refs: REFS,
  run: (o) => {
    const w = win(o, 1);
    const cmd = (o.str("command", "") ?? "").trim();
    if (!cmd || cmd.length > 2000 || cmd.includes("\0")) invalid("command is empty, longer than 2000 characters or contains NUL");
    const user = (o.str("user", "") ?? "").trim();
    if (!/^[A-Za-z_][A-Za-z0-9_.-]{0,31}$/.test(user)) invalid("user is not a valid user name");
    const { runs } = runsOf({ ...w, to: w.from + 400 * 86_400_000 }, o.int("count", 8, 1, 100));
    const [shell, ...stdin] = cmd.split(/(?<!\\)%/);
    return viz(
      page(
        T("Dry run (nothing is executed)", "ការដំណើរការសាកល្បង (គ្មានអ្វីត្រូវបានដំណើរការ)"),
        [
          `${w.expr} (${w.zone.id}) as ${user}`,
          `${T("Command", "ពាក្យបញ្ជា")}: ${shell}`,
          stdin.length ? `${T("Standard input (after the first %)", "stdin (ក្រោយ % ទីមួយ)")}: ${stdin.join("\\n")}` : "",
        ].filter(Boolean),
        "",
        ["#", `local (${w.zone.id})`, "UTC", "would run"],
        runs.map((r, i) => [i + 1, r.local, isoZ(r.utc), `${user}: ${shell}`]),
      ),
      "cron-dry-run",
      { runs: runs.length },
    );
  },
});

const misfire = tool({
  kh: "កម្មវិធីក្លែងធ្វើ Misfire របស់ Cron",
  ov: [
    "Takes a downtime window (the scheduler or host was off) and lists the runs that were missed, then shows which of them each catch-up policy would fire after the restart.",
    "យកបង្អួចពេលដែលមិនដំណើរការ (កម្មវិធីកំណត់ពេល ឬម៉ាស៊ីនបិទ) ហើយរាយការដំណើរការដែលខកខាន បន្ទាប់មកបង្ហាញថាគោលការណ៍ចាប់ឡើងវិញនីមួយៗនឹងបាញ់មួយណាក្រោយចាប់ផ្តើមឡើងវិញ។",
  ],
  use: [
    "Use it to choose between 'run once now', 'run all' and 'skip' for a job that must not be lost.",
    "ប្រើដើម្បីជ្រើសរវាង 'ដំណើរការម្តងឥឡូវ' 'ដំណើរការទាំងអស់' និង 'រំលង' សម្រាប់ការងារដែលមិនត្រូវបាត់។",
  ],
  limit: limitWith(
    "Models three generic policies; plain cron has no catch-up (anacron, Quartz misfire instructions, Kubernetes startingDeadlineSeconds and Spring each have their own rules).",
    "ធ្វើគំរូគោលការណ៍ទូទៅបី៖ cron ធម្មតាគ្មានការចាប់ឡើងវិញទេ (anacron, Quartz misfire, startingDeadlineSeconds របស់ Kubernetes និង Spring មានច្បាប់ផ្ទាល់ខ្លួន)។",
  ),
  options: [
    SCHEDULE,
    DIALECT,
    ZONE,
    txt("downFrom", "2026-01-15T00:00:00Z", ["Start of the downtime (ISO 8601).", "ការចាប់ផ្តើមនៃពេលមិនដំណើរការ (ISO 8601)។"]),
    txt("downTo", "2026-01-15T06:00:00Z", ["End of the downtime = restart time.", "ចុងបញ្ចប់នៃពេលមិនដំណើរការ = ពេលចាប់ផ្តើមឡើងវិញ។"]),
    num(
      "deadlineMinutes",
      0,
      [
        "Only catch up runs missed by less than this many minutes (0 = no limit).",
        "ចាប់ឡើងវិញតែការដំណើរការដែលខកខានតិចជាងចំនួននាទីនេះ (0 = គ្មានដែនកំណត់)។",
      ],
      0,
      100000,
    ),
  ],
  samples: [
    { schedule: "0 */2 * * *", downFrom: "2026-01-15T00:00:00Z", downTo: "2026-01-15T06:00:00Z" },
    { schedule: "30 2 * * *", downFrom: "2026-01-10T00:00:00Z", downTo: "2026-01-13T12:00:00Z", deadlineMinutes: 1440 },
  ],
  related: ["cron-missed-job-recovery-planner", "cron-missed-execution-detector", "cron-retry-simulator"],
  refs: ["anacron", "quartz-crontrigger", "k8s-cronjob", "man-crontab-5"],
  run: (o) => {
    const a = parseWhen(o.str("downFrom", "") ?? "", now(), "downFrom");
    const b = parseWhen(o.str("downTo", "") ?? "", now(), "downTo");
    if (!(b > a)) invalid("downTo must be after downFrom");
    if (b - a > 366 * 86_400_000) invalid("the downtime is longer than 366 days");
    const w = win(o, 1, false, a);
    const { runs, truncated } = runsOf({ ...w, to: b }, 1000);
    const dl = o.int("deadlineMinutes", 0, 0, 100000) * MIN;
    const eligible = dl ? runs.filter((r) => b - r.utc <= dl) : runs;
    return viz(
      page(
        T("Misfire simulation", "ការក្លែងធ្វើ Misfire"),
        [
          `${runs.length}${truncated ? "+" : ""} ${T("runs missed between", "ការដំណើរការខកខានរវាង")} ${isoZ(a)} ${T("and", "និង")} ${isoZ(b)}`,
          `${T("Catch up all", "ចាប់ឡើងវិញទាំងអស់")}: ${eligible.length} ${T("runs at once", "ការដំណើរការក្នុងពេលតែមួយ")}; ${T("catch up once", "ចាប់ឡើងវិញម្តង")}: ${eligible.length ? 1 : 0}; ${T("skip", "រំលង")}: 0; ${dl ? `${T("too old for the deadline", "ចាស់ពេកសម្រាប់ពេលកំណត់")}: ${runs.length - eligible.length}` : ""}`,
        ],
        laneChart(
          T("Missed runs", "ការដំណើរការខកខាន"),
          a,
          b,
          [{ label: "missed", spans: runs.map((r) => [r.utc, r.utc + (b - a) / 300] as [number, number]) }],
          w.zone,
        ),
        ["#", `local (${w.zone.id})`, "UTC", T("late by", "យឺតដោយ"), T("within deadline", "ក្នុងពេលកំណត់")],
        runs
          .slice(0, 300)
          .map((r, i) => [i + 1, r.local, isoZ(r.utc), `${Math.round((b - r.utc) / MIN)} min`, !dl || b - r.utc <= dl ? "yes" : "no"]),
        [
          T(
            "Plain cron runs none of these after a restart; this shows what a catch-up scheduler could do.",
            "cron ធម្មតាមិនដំណើរការអ្វីទាំងនេះក្រោយចាប់ផ្តើមឡើងវិញទេ៖ នេះបង្ហាញអ្វីដែលកម្មវិធីកំណត់ពេលចាប់ឡើងវិញអាចធ្វើ។",
          ),
        ],
      ),
      "cron-misfire",
      { missed: runs.length },
    );
  },
});

const retrySim = tool({
  kh: "កម្មវិធីក្លែងធ្វើការព្យាយាមឡើងវិញរបស់ Cron",
  ov: [
    "Simulates a job that fails a number of times before it succeeds, with a retry delay and optional exponential backoff, and shows each attempt and whether the retries run into the next scheduled run.",
    "ក្លែងធ្វើការងារដែលបរាជ័យចំនួនដងមុនជោគជ័យ ជាមួយការពន្យារការព្យាយាមឡើងវិញ និង backoff អិចស្ប៉ូណង់ស្យែលជាជម្រើស ហើយបង្ហាញការព្យាយាមនីមួយៗ និងថាតើការព្យាយាមឡើងវិញប៉ះការដំណើរការបន្ទាប់ឬអត់។",
  ],
  use: ["Use it to size the retry policy against the schedule interval.", "ប្រើដើម្បីកំណត់ទំហំគោលការណ៍ព្យាយាមឡើងវិញធៀបនឹងចន្លោះកាលវិភាគ។"],
  limit: limitWith(
    "Deterministic: the number of failures is the value you give, not a probability. Real failures are rarely that regular.",
    "កំណត់៖ ចំនួនការបរាជ័យជាតម្លៃដែលអ្នកផ្តល់ មិនមែនប្រូបាប៊ីលីតេទេ។ ការបរាជ័យពិតកម្រទៀងទាត់បែបនេះ។",
  ),
  options: [
    SCHEDULE,
    DIALECT,
    ZONE,
    FROM,
    num("failures", 2, ["Attempts that fail before the first success.", "ការព្យាយាមដែលបរាជ័យមុនជោគជ័យដំបូង។"], 0, 20),
    num("attemptMinutes", 2, ["Minutes one attempt takes.", "ចំនួននាទីដែលការព្យាយាមមួយចំណាយ។"], 0, 1440),
    num("delayMinutes", 5, ["First delay between attempts, minutes.", "ការពន្យារដំបូងរវាងការព្យាយាម ជានាទី។"], 0, 1440),
    num("factor", 2, ["Backoff factor (1 = constant delay).", "កត្តា backoff (1 = ការពន្យារថេរ)។"], 1, 10),
    num("maxAttempts", 5, ["Maximum attempts including the first.", "ការព្យាយាមអតិបរមារួមទាំងលើកដំបូង។"], 1, 20),
  ],
  samples: [S({ schedule: "*/30 * * * *" }), S({ schedule: "0 * * * *", failures: 10, maxAttempts: 4, factor: 3 })],
  related: ["cron-job-retry-generator", "cron-exponential-backoff-generator", "cron-concurrent-execution-simulator"],
  refs: REFS,
  run: (o) => {
    const w = win(o, 1);
    const { runs } = runsOf({ ...w, to: w.from + 366 * 86_400_000 }, 2);
    if (runs.length === 0) invalid("the schedule has no run after the start time");
    const att = o.int("attemptMinutes", 2, 0, 1440);
    const max = o.int("maxAttempts", 5, 1, 20);
    const fails = o.int("failures", 2, 0, 20);
    const factor = Number(o.str("factor", "2")) || 1;
    let delay = o.int("delayMinutes", 5, 0, 1440);
    let t = 0;
    const rows: (string | number)[][] = [];
    let ok = false;
    for (let i = 1; i <= max; i += 1) {
      const ends = t + att;
      const success = i > fails;
      rows.push([
        i,
        isoZ(runs[0].utc + t * MIN),
        isoZ(runs[0].utc + ends * MIN),
        success ? "success" : "failed",
        success || i === max ? "-" : `wait ${Math.round(delay)} min`,
      ]);
      if (success) {
        ok = true;
        break;
      }
      t = ends + Math.round(delay);
      delay *= factor;
    }
    const gap = runs[1] ? (runs[1].utc - runs[0].utc) / MIN : Infinity;
    const lastEnd = Math.round(t + (ok ? 0 : att));
    const clash = runs[1] && lastEnd > gap;
    return viz(
      page(
        T("Retry simulation", "ការក្លែងធ្វើការព្យាយាមឡើងវិញ"),
        [
          ok
            ? T("The job succeeds after the retries.", "ការងារជោគជ័យក្រោយការព្យាយាមឡើងវិញ។")
            : T("The job still fails after the last attempt.", "ការងារនៅតែបរាជ័យក្រោយការព្យាយាមចុងក្រោយ។"),
          clash
            ? T(
                `The last attempt ends ${lastEnd} minutes after the start, but the next run is only ${gap} minutes away: the runs overlap.`,
                `ការព្យាយាមចុងក្រោយបញ្ចប់ ${lastEnd} នាទីក្រោយចាប់ផ្តើម ប៉ុន្តែការដំណើរការបន្ទាប់នៅត្រឹម ${gap} នាទី៖ ការដំណើរការត្រួតគ្នា។`,
              )
            : T("The retries finish before the next scheduled run.", "ការព្យាយាមឡើងវិញចប់មុនការដំណើរការបន្ទាប់។"),
        ],
        "",
        ["attempt", "start (UTC)", "end (UTC)", "result", "then"],
        rows,
      ),
      "cron-retry-sim",
      { attempts: rows.length },
    );
  },
});

const concurrent = tool({
  kh: "កម្មវិធីក្លែងធ្វើការដំណើរការស្របគ្នារបស់ Cron",
  ov: [
    "Gives each run a duration and counts how many runs of the same job are active at the same time, for the three Kubernetes-style policies: allow, forbid (skip the new run) and replace (stop the old one).",
    "ផ្តល់រយៈពេលដល់ការដំណើរការនីមួយៗ ហើយរាប់ចំនួនការដំណើរការនៃការងារតែមួយដែលសកម្មក្នុងពេលតែមួយ សម្រាប់គោលការណ៍បីបែប Kubernetes៖ allow, forbid (រំលងការដំណើរការថ្មី) និង replace (បញ្ឈប់ចាស់)។",
  ],
  use: ["Use it to see whether a slow job will pile up on itself.", "ប្រើដើម្បីមើលថាតើការងារយឺតនឹងកកស្ទះលើខ្លួនឯងឬអត់។"],
  limit: limitWith(
    "Uses one fixed duration for every run; real durations vary. Simulates the 1,000 first runs only.",
    "ប្រើរយៈពេលថេរមួយសម្រាប់គ្រប់ការដំណើរការ៖ រយៈពេលពិតប្រែប្រួល។ ក្លែងធ្វើ 1,000 ដំបូងប៉ុណ្ណោះ។",
  ),
  options: [
    SCHEDULE,
    DIALECT,
    ZONE,
    FROM,
    DAYS(1, 31),
    num("durationMinutes", 12, ["Minutes each run takes.", "ចំនួននាទីដែលការដំណើរការនីមួយៗចំណាយ។"], 0, 100000),
    sel("policy", ["allow", "forbid", "replace"], "allow", ["Concurrency policy.", "គោលការណ៍ស្របគ្នា។"]),
  ],
  samples: [
    S({ schedule: "*/5 * * * *", durationMinutes: 12, days: 1 }),
    S({ schedule: "*/10 * * * *", durationMinutes: 25, policy: "forbid", days: 1 }),
  ],
  related: ["cron-schedule-conflict-simulator", "cron-concurrent-execution-prevention-generator", "cron-job-duration-simulator"],
  refs: ["k8s-cronjob", "flock", "man-crontab-5"],
  run: (o) => {
    const w = win(o, o.int("days", 1, 1, 31));
    const dur = o.int("durationMinutes", 12, 0, 100000) * MIN;
    const policy = o.str("policy", "allow");
    const { runs, truncated } = runsOf(w, 1000);
    const active: { s: number; e: number }[] = [];
    let started = 0;
    let skipped = 0;
    let replaced = 0;
    let peak = 0;
    const spans: [number, number][] = [];
    for (const r of runs) {
      for (let i = active.length - 1; i >= 0; i -= 1) if (active[i].e <= r.utc) active.splice(i, 1);
      if (policy === "forbid" && active.length > 0) {
        skipped += 1;
        continue;
      }
      if (policy === "replace" && active.length > 0) {
        for (const a of active) {
          a.e = r.utc;
          replaced += 1;
        }
        active.length = 0;
      }
      const s = { s: r.utc, e: r.utc + dur };
      active.push(s);
      spans.push([s.s, s.e]);
      started += 1;
      peak = Math.max(peak, active.length);
    }
    const last = spans.length ? spans[spans.length - 1][1] : w.to;
    return viz(
      page(
        T("Concurrent execution simulation", "ការក្លែងធ្វើការដំណើរការស្របគ្នា"),
        [
          `${started} ${T("started", "ចាប់ផ្តើម")}, ${skipped} ${T("skipped", "រំលង")}, ${replaced} ${T("replaced", "ជំនួស")}; ${T("most active at the same time", "សកម្មច្រើនបំផុតក្នុងពេលតែមួយ")}: ${peak}${truncated ? " (first 1,000 runs)" : ""}`,
        ],
        laneChart(`${policy}`, w.from, Math.max(w.to, last), [{ label: policy ?? "", spans: spans.slice(0, 400) }], w.zone),
        ["policy", "started", "skipped", "replaced", "peak"],
        [[policy ?? "", started, skipped, replaced, peak]],
      ),
      "cron-concurrency",
      { peak },
    );
  },
});

const durationSim = tool({
  kh: "កម្មវិធីក្លែងធ្វើរយៈពេលការងាររបស់ Cron",
  ov: [
    "Compares a job's shortest, typical and longest duration with the gaps of its schedule and says how much room is left before the next run.",
    "ប្រៀបធៀបរយៈពេលខ្លីបំផុត ធម្មតា និងវែងបំផុតរបស់ការងារជាមួយគម្លាតនៃកាលវិភាគ ហើយប្រាប់ថានៅសល់កន្លែងប៉ុនណាមុនការដំណើរការបន្ទាប់។",
  ],
  use: ["Use it to check that a growing job still fits in its interval.", "ប្រើដើម្បីពិនិត្យថាការងារដែលកំពុងធំឡើងនៅតែសមក្នុងចន្លោះរបស់វា។"],
  limit: limitWith(
    "Compares against the shortest and the longest gap in the first 1,000 runs only.",
    "ប្រៀបធៀបជាមួយគម្លាតខ្លីបំផុត និងវែងបំផុតក្នុង 1,000 ដំបូងប៉ុណ្ណោះ។",
  ),
  options: [
    SCHEDULE,
    DIALECT,
    ZONE,
    FROM,
    DAYS(7, 90),
    num("minMinutes", 3, ["Shortest duration, minutes.", "រយៈពេលខ្លីបំផុត ជានាទី។"], 0, 100000),
    num("typicalMinutes", 8, ["Typical duration, minutes.", "រយៈពេលធម្មតា ជានាទី។"], 0, 100000),
    num("maxMinutes", 20, ["Longest duration, minutes.", "រយៈពេលវែងបំផុត ជានាទី។"], 0, 100000),
  ],
  samples: [S({ schedule: "*/10 * * * *" }), S({ schedule: "0 * * * *", minMinutes: 20, typicalMinutes: 45, maxMinutes: 75 })],
  related: ["cron-concurrent-execution-simulator", "cron-job-runtime-calculator", "cron-job-timeout-generator"],
  refs: REFS,
  run: (o) => {
    const w = win(o, o.int("days", 7, 1, 90));
    const { runs } = runsOf(w, 1000);
    const gaps = runs.slice(1).map((r, i) => (r.utc - runs[i].utc) / MIN);
    if (!gaps.length) invalid("fewer than two runs in the window: nothing to compare");
    const g0 = Math.min(...gaps);
    const g1 = Math.max(...gaps);
    const rows = [
      [T("shortest", "ខ្លីបំផុត"), o.int("minMinutes", 3, 0, 100000)],
      [T("typical", "ធម្មតា"), o.int("typicalMinutes", 8, 0, 100000)],
      [T("longest", "វែងបំផុត"), o.int("maxMinutes", 20, 0, 100000)],
    ].map(([n, v]) => [
      n,
      v,
      g0 - Number(v),
      Number(v) > g0 ? T("overlaps the next run in the tightest slot", "ត្រួតការដំណើរការបន្ទាប់ក្នុងរន្ធតឹងបំផុត") : T("fits", "សម"),
    ]);
    return viz(
      page(
        T("Job duration check", "ការពិនិត្យរយៈពេលការងារ"),
        [`${T("Gap between runs", "គម្លាតរវាងការដំណើរការ")}: ${g0} .. ${g1} ${T("min", "នាទី")} (${runs.length} ${T("runs", "ការដំណើរការ")})`],
        "",
        ["duration", "minutes", "room in the tightest gap (min)", "result"],
        rows,
      ),
      "cron-duration",
      {},
    );
  },
});

// ------------------------------------------------------------------------------------------------- exporters
const EXP = [
  SCHEDULE,
  DIALECT,
  ZONE,
  FROM,
  num("count", 50, ["Number of runs to export.", "ចំនួនការដំណើរការដែលត្រូវនាំចេញ។"], 1, 1000),
  txt("title", "Nightly job", ["Name used in the file (calendar event title).", "ឈ្មោះដែលប្រើក្នុងឯកសារ (ចំណងជើងព្រឹត្តិការណ៍ប្រតិទិន)។"]),
];
const runsFor = (o: Parameters<typeof win>[0]) => {
  const w = win(o, 1);
  const { runs } = runsOf({ ...w, to: w.from + 100 * 366 * 86_400_000 }, o.int("count", 50, 1, 1000));
  return { w, runs };
};
/** Neutralises spreadsheet formulas in a text cell. */
export const cell = (s: string): string => (/^[=+\-@\t\r]/.test(s) ? `'${s}` : s);
const csvq = (s: string): string => `"${cell(s).replace(/"/g, '""')}"`;
const title = (o: Parameters<typeof win>[0]): string => {
  const t = (o.str("title", "") ?? "").replace(/[\r\n\0]/g, " ").trim();
  if (t.length > 120) invalid("title is longer than 120 characters");
  return t;
};
const EXPOPT = (fmtName: string): CronToolShape => ({
  related: ["cron-schedule-exporter", "cron-schedule-to-json", "cron-schedule-to-icalendar"].filter((s) => s !== fmtName),
  refs: REFS,
});
type CronToolShape = { related: string[]; refs: string[] };
const expTool = (
  kh: string,
  ovEn: string,
  ovKh: string,
  slug: string,
  mime: string,
  file: string,
  build: (
    rows: { i: number; local: string; utc: string; offset: string; ms: number }[],
    w: ReturnType<typeof win>,
    name: string,
    expr: string,
  ) => string,
  extra = [],
) =>
  tool({
    kh,
    ov: [ovEn, ovKh],
    use: [
      "Use it to hand the run times to a spreadsheet, a calendar or another program.",
      "ប្រើដើម្បីប្រគល់ពេលដំណើរការទៅ spreadsheet ប្រតិទិន ឬកម្មវិធីផ្សេង។",
    ],
    limit: limitWith(
      "Exports at most 1,000 runs from the start date; the file is created in your browser. A text file does not carry the expression's rules, only the computed instants.",
      "នាំចេញយ៉ាងច្រើន 1,000 ដងពីកាលបរិច្ឆេទចាប់ផ្តើម៖ ឯកសារត្រូវបានបង្កើតក្នុងកម្មវិធីរុករកផ្ទាល់ខ្លួនរបស់អ្នក។ ឯកសារអត្ថបទមិនមានច្បាប់នៃកន្សោមទេ មានតែពេលដែលបានគណនា។",
    ),
    options: [...EXP, ...extra],
    samples: [S({ count: 5 }), S({ schedule: "0 9 * * 1-5", scheduleZone: "Asia/Phnom_Penh", count: 3, title: '=HYPERLINK("x")' })],
    ...EXPOPT(slug),
    run: (o) => {
      const { w, runs } = runsFor(o);
      const rows = runs.map((r, i) => ({ i: i + 1, local: r.local, utc: isoZ(r.utc), offset: r.offset, ms: r.utc }));
      return out(build(rows, w, title(o), w.expr), file, { runs: rows.length }, mime);
    },
  });

const toCsv = expTool(
  "ឧបករណ៍បម្លែងកាលវិភាគ Cron ទៅ CSV",
  "Exports the next runs as CSV (index, local time, UTC, offset) with formula characters neutralised.",
  "នាំចេញការដំណើរការបន្ទាប់ជា CSV (លេខ ម៉ោងមូលដ្ឋាន UTC offset) ដោយបំបាត់តួអក្សររូបមន្ត។",
  "cron-schedule-to-csv",
  "text/csv",
  "cron-schedule.csv",
  (rows, w, name, expr) =>
    [
      "index,local,utc,offset,name,expression,zone",
      ...rows.map((r) => [r.i, csvq(r.local), csvq(r.utc), `"${r.offset}"`, csvq(name), csvq(expr), csvq(w.zone.id)].join(",")),
    ].join("\r\n") + "\r\n",
);
const toJson = expTool(
  "ឧបករណ៍បម្លែងកាលវិភាគ Cron ទៅ JSON",
  "Exports the next runs as JSON with the expression, the zone and every instant.",
  "នាំចេញការដំណើរការបន្ទាប់ជា JSON ជាមួយកន្សោម ល្វែងម៉ោង និងពេលនីមួយៗ។",
  "cron-schedule-to-json",
  "application/json",
  "cron-schedule.json",
  (rows, w, name, expr) =>
    JSON.stringify(
      {
        name,
        expression: expr,
        zone: w.zone.id,
        count: rows.length,
        runs: rows.map((r) => ({ index: r.i, local: r.local, utc: r.utc, offset: r.offset })),
      },
      null,
      2,
    ),
);
const toExcel = expTool(
  "ឧបករណ៍បម្លែងកាលវិភាគ Cron ទៅ Excel",
  "Exports the next runs as a SpreadsheetML 2003 .xls file that Excel and LibreOffice open directly.",
  "នាំចេញការដំណើរការបន្ទាប់ជាឯកសារ SpreadsheetML 2003 .xls ដែល Excel និង LibreOffice បើកដោយផ្ទាល់។",
  "cron-schedule-to-excel",
  "application/vnd.ms-excel",
  "cron-schedule.xls",
  (rows, w, name, expr) => {
    const c = (v: string) => `<Cell><Data ss:Type="String">${esc(cell(v))}</Data></Cell>`;
    const r = (xs: string[]) => `<Row>${xs.map(c).join("")}</Row>`;
    return `<?xml version="1.0" encoding="UTF-8"?>\n<?mso-application progid="Excel.Sheet"?>\n<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="Cron"><Table>${r(["index", "local", "utc", "offset", "name", "expression", "zone"])}${rows.map((x) => r([String(x.i), x.local, x.utc, x.offset, name, expr, w.zone.id])).join("")}</Table></Worksheet></Workbook>\n`;
  },
);
/** RFC 5545 text escaping. */
const ics = (s: string): string => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const fold = (l: string): string => {
  const parts: string[] = [];
  let rest = l;
  while (Buffer.byteLength(rest) > 73) {
    let n = 73;
    while (Buffer.byteLength(rest.slice(0, n)) > 73) n -= 1;
    parts.push(rest.slice(0, n));
    rest = rest.slice(n);
  }
  parts.push(rest);
  return parts.join("\r\n ");
};
const toIcs = expTool(
  "ឧបករណ៍បម្លែងកាលវិភាគ Cron ទៅ iCalendar",
  "Exports the next runs as an iCalendar (.ics) file with one event per run, in UTC, for any calendar program.",
  "នាំចេញការដំណើរការបន្ទាប់ជាឯកសារ iCalendar (.ics) មួយព្រឹត្តិការណ៍ក្នុងមួយការដំណើរការ ជា UTC សម្រាប់កម្មវិធីប្រតិទិនណាមួយ។",
  "cron-schedule-to-icalendar",
  "text/calendar",
  "cron-schedule.ics",
  (rows, w, name, expr) => {
    const stamp = new Date(now())
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}Z$/, "Z");
    const z = (iso: string) => iso.replace(/[-:]/g, "");
    const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//LearningMode//Cron schedule//EN", "CALSCALE:GREGORIAN"];
    for (const r of rows)
      L.push(
        "BEGIN:VEVENT",
        `UID:cron-${r.ms}-${r.i}@shadowtools.invalid`,
        `DTSTAMP:${stamp}`,
        `DTSTART:${z(r.utc)}`,
        `DTEND:${z(isoZ(r.ms + 15 * MIN))}`,
        fold(`SUMMARY:${ics(name || "Cron job")}`),
        fold(`DESCRIPTION:${ics(`cron ${expr} (${w.zone.id})`)}`),
        "END:VEVENT",
      );
    L.push("END:VCALENDAR");
    return L.join("\r\n") + "\r\n";
  },
  [
    num(
      "minutes",
      15,
      ["Event length shown in the calendar (not used for the job).", "ប្រវែងព្រឹត្តិការណ៍ដែលបង្ហាញក្នុងប្រតិទិន (មិនប្រើសម្រាប់ការងារ)។"],
      1,
      1440,
    ),
  ] as never,
);

const exporter = tool({
  kh: "កម្មវិធីនាំចេញកាលវិភាគ Cron",
  ov: [
    "Exports the next runs of a schedule in the format you choose: CSV, TSV, JSON, Markdown table or plain list.",
    "នាំចេញការដំណើរការបន្ទាប់នៃកាលវិភាគក្នុងទម្រង់ដែលអ្នកជ្រើស៖ CSV, TSV, JSON តារាង Markdown ឬបញ្ជីធម្មតា។",
  ],
  use: ["Use it for a quick copy into a ticket, a wiki or a script.", "ប្រើសម្រាប់ចម្លងរហ័សទៅសំបុត្រ wiki ឬស្គ្រីប។"],
  limit: limitWith(
    "Exports at most 1,000 runs. For Excel or a calendar use the dedicated exporters.",
    "នាំចេញយ៉ាងច្រើន 1,000 ដង។ សម្រាប់ Excel ឬប្រតិទិន ប្រើកម្មវិធីនាំចេញដាច់ដោយឡែក។",
  ),
  options: [...EXP, sel("format", ["csv", "tsv", "json", "markdown", "list"], "markdown", ["Output format.", "ទម្រង់លទ្ធផល។"])],
  samples: [S({ count: 4 }), S({ format: "csv", count: 3, scheduleZone: "Asia/Phnom_Penh" })],
  related: ["cron-schedule-to-csv", "cron-schedule-to-json", "cron-schedule-to-icalendar"],
  refs: REFS,
  run: (o) => {
    const { w, runs } = runsFor(o);
    const f = o.str("format", "markdown");
    const rows = runs.map((r, i) => [String(i + 1), r.local, isoZ(r.utc), r.offset]);
    if (f === "json")
      return out(
        JSON.stringify({ expression: w.expr, zone: w.zone.id, runs: rows.map((r) => ({ local: r[1], utc: r[2], offset: r[3] })) }, null, 2),
        "cron-runs.json",
        {},
        "application/json",
      );
    if (f === "csv" || f === "tsv") {
      const d = f === "csv" ? "," : "\t";
      return out(
        [["index", "local", "utc", "offset"], ...rows]
          .map((r) => r.map((c) => (f === "csv" ? csvq(c) : cell(c).replace(/[\t\r\n]/g, " "))).join(d))
          .join("\r\n") + "\r\n",
        `cron-runs.${f}`,
        {},
        f === "csv" ? "text/csv" : "text/tab-separated-values",
      );
    }
    if (f === "list") return out(rows.map((r) => r[2]).join("\n") + "\n", "cron-runs.txt", {}, "text/plain");
    return out(
      ["| # | local | UTC | offset |", "|---|---|---|---|", ...rows.map((r) => `| ${r.join(" | ")} |`)].join("\n") + "\n",
      "cron-runs.md",
      {},
      "text/markdown",
    );
  },
});

void shq;
void ZONE;

export const visualizationTest: Record<string, CronTool> = {
  "cron-schedule-dry-run-simulator": dryRun,
  "cron-misfire-simulator": misfire,
  "cron-retry-simulator": retrySim,
  "cron-concurrent-execution-simulator": concurrent,
  "cron-job-duration-simulator": durationSim,
  "cron-schedule-exporter": exporter,
  "cron-schedule-to-csv": toCsv,
  "cron-schedule-to-json": toJson,
  "cron-schedule-to-excel": toExcel,
  "cron-schedule-to-icalendar": toIcs,
};
