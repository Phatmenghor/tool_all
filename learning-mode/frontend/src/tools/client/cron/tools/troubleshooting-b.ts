/* Cron troubleshooting, part 2: missing newline, time zone, DST, time mismatch, duplicates, diagnostic script and report generators. */
import type { CronTool } from "../core/spec";
import { fence, h2, inputD, invalid, isKh, num, oneLine, opt, out, pick, safeName, selD, shq, tool, txt } from "../core/c-kit";
import { scriptTool } from "../core/c-script";
import { bilingual, isoZ, table } from "../core/c-log";
import { diagnose } from "../core/c-diag";
import { parseCrontab } from "../core/b-crontab";
import { cronOf, isoUtc, parseWhen, runsAfter, runsBefore, zoneOf } from "../core/c-engine";
import { DIALECT_IDS, type DialectId } from "../core/cron-dialects";
import { now } from "../core/clock";
import { SAMPLE_LOG, readLog, YEAR_OPT, ZONE_OPT, LOG_INPUT, isStart, runKey } from "../core/c-logkit";
import { DIAG_LIMIT, REFS, causesSection, diagTool } from "../core/c-diagkit";
import { UTC } from "../core/cron-zone";

const SCHED = [
  txt("schedule", "30 2 * * *", ["The cron expression of the job.", "កន្សោម cron របស់ការងារ។"]),
  selD("dialect", DIALECT_IDS, "unix", ["Dialect of the expression.", "Dialect នៃកន្សោម។"]),
  txt("scheduleZone", "America/New_York", ["IANA zone the schedule is meant in.", "ល្វែងម៉ោង IANA ដែលកាលវិភាគមានន័យ។"]),
  txt("hostZone", "UTC", [
    "IANA zone the cron daemon actually uses (host time zone).",
    "ល្វែងម៉ោង IANA ដែល daemon cron ប្រើជាក់ស្តែង (ល្វែងម៉ោងម៉ាស៊ីន)។",
  ]),
  txt("from", "", ["Start of the look (ISO 8601). Empty = now.", "ការចាប់ផ្តើមនៃការមើល (ISO 8601)។ ទទេ = ឥឡូវ។"]),
];
const schedOf = (o: { str: (n: string, d?: string | null) => string | null }) => ({
  cron: cronOf(o.str("schedule", "") ?? "", (o.str("dialect", "unix") ?? "unix") as DialectId),
  sz: zoneOf(o.str("scheduleZone", "UTC") ?? "UTC"),
  hz: zoneOf(o.str("hostZone", "UTC") ?? "UTC"),
});
const fromOf = (o: { str: (n: string, d?: string | null) => string | null }): number => {
  const t = (o.str("from", "") ?? "").trim();
  return t ? parseWhen(t, now(), "from") : now();
};
const ENGINE_LIMIT: [string, string] = [
  `${DIAG_LIMIT[0]} The schedule part uses the shared schedule engine (zone rules from the browser's IANA data); it shows what the expression means, and the daemon's own DST handling can differ.`,
  `${DIAG_LIMIT[1]} ផ្នែកកាលវិភាគប្រើម៉ាស៊ីនកាលវិភាគរួម (ច្បាប់ល្វែងម៉ោងពីទិន្នន័យ IANA របស់កម្មវិធីរុករក)៖ វាបង្ហាញអត្ថន័យនៃកន្សោម ហើយការដោះស្រាយ DST របស់ daemon ខ្លួនឯងអាចខុស។`,
];

// ------------------------------------------------------------------------------------------------- missing newline
const missingNewline = tool({
  kh: "ឧបករណ៍រកបន្ទាត់ថ្មីដែលបាត់នៅចុង Crontab",
  ov: [
    "Checks a pasted crontab for the file-format problems that make cron ignore the last line: no final newline, Windows line endings, a byte order mark, and a last line that is a job.",
    "ពិនិត្យ crontab ដែលបិទភ្ជាប់រកបញ្ហាទម្រង់ឯកសារដែលធ្វើឲ្យ cron មិនអើពើបន្ទាត់ចុងក្រោយ៖ គ្មានបន្ទាត់ថ្មីចុងក្រោយ ចុងបន្ទាត់ Windows byte order mark និងបន្ទាត់ចុងក្រោយជាការងារ។",
  ],
  use: ["Use it when the last job of a file in /etc/cron.d never runs.", "ប្រើពេលការងារចុងក្រោយនៃឯកសារក្នុង /etc/cron.d មិនដែលដំណើរការ។"],
  limit: [
    "Looks at the text exactly as pasted: a browser text box may drop a final newline that the real file has, so a 'missing newline' here is a reason to check the file with tail -c1 file | xxd, not proof. Up to 5 MB.",
    "មើលអត្ថបទដូចដែលបានបិទភ្ជាប់ពិតប្រាកដ៖ ប្រអប់អត្ថបទរបស់កម្មវិធីរុករកអាចទម្លាក់បន្ទាត់ថ្មីចុងក្រោយដែលឯកសារពិតមាន ដូច្នេះ 'ខ្វះបន្ទាត់ថ្មី' នៅទីនេះជាមូលហេតុដើម្បីពិនិត្យឯកសារដោយ tail -c1 file | xxd មិនមែនភស្តុតាងទេ។ រហូតដល់ 5 MB។",
  ],
  input: true,
  options: [inputD(["Paste the crontab (crontab -l, a file of /etc/cron.d).", "បិទភ្ជាប់ crontab (crontab -l ឯកសារក្នុង /etc/cron.d)។"])],
  samples: [
    { input: "MAILTO=ops@example.com\n0 2 * * * root /usr/local/bin/backup.sh\n30 3 * * * root /usr/local/bin/clean.sh" },
    { input: "0 2 * * * root /usr/local/bin/backup.sh\r\n30 3 * * * root /usr/local/bin/clean.sh\r\n" },
  ],
  related: ["cron-syntax-error-analyzer", "cron-job-not-running-analyzer", "cron-bad-file-mode-analyzer"],
  refs: REFS,
  run: (_o, text) => {
    if (text.length > 5_000_000) invalid("the text is longer than 5 MB");
    if (text.includes("\0")) invalid("NUL");
    const f = parseCrontab(text, false);
    const lastLine = [...f.entries].reverse().find((e) => e.kind !== "blank");
    const rows: [string, string, string][] = [
      [
        bilingual("Final newline", "បន្ទាត់ថ្មីចុងក្រោយ"),
        f.endsWithNewline ? bilingual("ok", "ត្រឹមត្រូវ") : bilingual("MISSING", "បាត់"),
        f.endsWithNewline
          ? "-"
          : bilingual(
              "Add a newline at the end; cron versions differ in whether they accept the last line without one.",
              "បន្ថែមបន្ទាត់ថ្មីនៅចុង៖ កំណែ cron ខុសគ្នាថាតើវាទទួលបន្ទាត់ចុងក្រោយដែលគ្មានវាឬអត់។",
            ),
      ],
      [
        bilingual("Line endings", "ចុងបន្ទាត់"),
        f.hasCrlf ? bilingual("CRLF found", "រកឃើញ CRLF") : "LF",
        f.hasCrlf
          ? bilingual(
              "dos2unix file (the carriage return becomes part of the command).",
              "dos2unix file (carriage return ក្លាយជាផ្នែកនៃពាក្យបញ្ជា)។",
            )
          : "-",
      ],
      [
        bilingual("Byte order mark", "សញ្ញា byte order mark (BOM)"),
        f.hasBom ? bilingual("found", "រកឃើញ") : bilingual("no", "ទេ"),
        f.hasBom ? bilingual("Save as UTF-8 without BOM.", "រក្សាទុកជា UTF-8 គ្មាន BOM។") : "-",
      ],
      [
        bilingual("Last non-blank line", "បន្ទាត់ចុងក្រោយមិនទទេ"),
        lastLine ? `${lastLine.kind} (${bilingual("line", "បន្ទាត់")} ${lastLine.line})` : "-",
        lastLine?.kind === "job" && !f.endsWithNewline
          ? bilingual("This job line is the one at risk.", "បន្ទាត់ការងារនេះគឺជាបន្ទាត់ដែលប្រថុយប្រថាន។")
          : "-",
      ],
    ];
    const bad = !f.endsWithNewline || f.hasCrlf || f.hasBom;
    return out(
      [
        `# ${bilingual("Crontab file format", "ទម្រង់ឯកសារ crontab")}`,
        "",
        table(["check", "result", "what to do"], rows),
        "",
        bad
          ? bilingual("At least one format problem was found. Fix it and re-check.", "រកឃើញបញ្ហាទម្រង់យ៉ាងតិចមួយ។ ជួសជុល ហើយពិនិត្យម្តងទៀត។")
          : bilingual("No format problem found in the pasted text.", "រកមិនឃើញបញ្ហាទម្រង់ក្នុងអត្ថបទដែលបិទភ្ជាប់ទេ។"),
        "",
        fence("tail -c1 /etc/cron.d/app | xxd   # 0a means the file ends with a newline\nprintf '\\n' >> /etc/cron.d/app", "bash"),
      ].join("\n"),
      "crontab-format.md",
      { problems: bad ? 1 : 0 },
      "text/markdown",
    );
  },
});

// ------------------------------------------------------------------------------------------------- time zone / mismatch / DST
const tzErr = tool({
  kh: "ឧបករណ៍វិភាគកំហុសល្វែងម៉ោងរបស់ Cron",
  ov: [
    "Shows what a schedule means in the zone you intended, in the host's zone and in UTC (next runs side by side), and matches any text you paste for time zone clues.",
    "បង្ហាញអត្ថន័យនៃកាលវិភាគក្នុងល្វែងម៉ោងដែលអ្នកចង់បាន ក្នុងល្វែងម៉ោងរបស់ម៉ាស៊ីន និងក្នុង UTC (ការដំណើរការបន្ទាប់ទន្ទឹមគ្នា) ហើយផ្គូផ្គងអត្ថបទណាមួយដែលអ្នកបិទភ្ជាប់រកតម្រុយល្វែងម៉ោង។",
  ],
  use: ["Use it when a job runs at a different hour than you expected.", "ប្រើពេលការងារដំណើរការនៅម៉ោងខុសពីអ្នករំពឹង។"],
  limit: ENGINE_LIMIT,
  input: true,
  options: [
    opt(
      "input",
      "textarea",
      [
        "Optional: log or settings text that mentions the time zone (TZ=, CRON_TZ=, timedatectl output).",
        "ស្រេចចិត្ត៖ កំណត់ហេតុ ឬអត្ថបទការកំណត់ដែលលើកឡើងល្វែងម៉ោង (TZ=, CRON_TZ=, លទ្ធផល timedatectl)។",
      ],
      { required: false },
    ),
    ...SCHED,
    num("count", 5, ["Next runs to show.", "ការដំណើរការបន្ទាប់ដែលត្រូវបង្ហាញ។"], 1, 50),
  ],
  samples: [
    { input: "Time zone: Etc/UTC (UTC, +0000)\nCRON_TZ=America/New_York", from: "2026-03-05T00:00:00Z" },
    { schedule: "0 9 * * 1-5", scheduleZone: "Asia/Phnom_Penh", hostZone: "UTC", count: 3 },
  ],
  related: ["cron-execution-time-mismatch-analyzer", "cron-daylight-saving-time-error-analyzer", "cron-time-zone-simulator"],
  refs: ["iana-tz", "man-crontab-5"],
  run: (o, text) => {
    const { cron, sz, hz } = schedOf(o);
    const from = fromOf(o);
    const n = o.int("count", 5, 1, 50);
    const a = runsAfter(cron, from, n, sz);
    const b = runsAfter(cron, from, n, hz);
    const rows = a.map((r, i) => [
      i + 1,
      r.local,
      isoZ(r.utc),
      b[i] ? b[i].local : "-",
      b[i] ? isoZ(b[i].utc) : "-",
      b[i] ? `${Math.round((b[i].utc - r.utc) / 60000)} min` : "-",
    ]);
    const found = text.trim() ? diagnose(text, ["tz"]) : [];
    const same = a.every((r, i) => b[i] && b[i].utc === r.utc);
    return out(
      [
        `# ${bilingual("Time zone check", "ការត្រួតពិនិត្យល្វែងម៉ោង")}`,
        "",
        `${bilingual("Schedule", "កាលវិភាគ")}: \`${o.str("schedule", "")}\`; ${bilingual("intended zone", "ល្វែងម៉ោងដែលចង់បាន")}: ${sz.id}; ${bilingual("host zone", "ល្វែងម៉ោងម៉ាស៊ីន")}: ${hz.id}`,
        "",
        table(["#", `local in ${sz.id}`, "UTC", `local in ${hz.id}`, "UTC", "difference"], rows),
        "",
        same
          ? bilingual("In this period both zones give the same instants.", "ក្នុងរយៈពេលនេះល្វែងម៉ោងទាំងពីរផ្តល់ពេលដូចគ្នា។")
          : bilingual(
              "The two zones give DIFFERENT instants: if the daemon uses the host zone, the job runs at the right-hand times, not the intended ones.",
              "ល្វែងម៉ោងទាំងពីរផ្តល់ពេលខុសគ្នា៖ បើ daemon ប្រើល្វែងម៉ោងម៉ាស៊ីន ការងារដំណើរការនៅពេលខាងស្តាំ មិនមែនពេលដែលចង់បានទេ។",
            ),
        ...(text.trim() ? ["", h2("Clues in your text", "តម្រុយក្នុងអត្ថបទរបស់អ្នក"), "", causesSection(found)] : []),
        "",
        bilingual(
          "Vixie cron has no per-job zone: CRON_TZ is supported by cronie and some others but not by every daemon. These are possible explanations, not a diagnosis.",
          "Vixie cron គ្មានល្វែងម៉ោងក្នុងមួយការងារទេ៖ CRON_TZ ត្រូវបានគាំទ្រដោយ cronie និងមួយចំនួនប៉ុន្តែមិនមែនគ្រប់ daemon ទេ។ ទាំងនេះជាការពន្យល់ដែលអាចមាន មិនមែនការធ្វើរោគវិនិច្ឆ័យទេ។",
        ),
      ].join("\n"),
      "cron-timezone.md",
      { same },
      "text/markdown",
    );
  },
});

const OBS_RE = /(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:?\d{2})?)/;
const mismatch = tool({
  kh: "ឧបករណ៍វិភាគភាពមិនត្រូវគ្នានៃពេលដំណើរការរបស់ Cron",
  ov: [
    "Takes the times a job actually ran and tests which reading of the schedule explains them: the intended zone, the host zone or UTC, and by how many minutes each one is off.",
    "យកពេលដែលការងារបានដំណើរការជាក់ស្តែង ហើយសាកល្បងថាការអានកាលវិភាគណាពន្យល់វា៖ ល្វែងម៉ោងដែលចង់បាន ល្វែងម៉ោងម៉ាស៊ីន ឬ UTC និងចន្លោះប៉ុន្មាននាទីដែលនីមួយៗខុស។",
  ],
  use: ["Use it when a job runs at a consistent but wrong time.", "ប្រើពេលការងារដំណើរការនៅពេលខុសប៉ុន្តែស្មើគ្នា។"],
  limit: ENGINE_LIMIT,
  input: true,
  options: [
    inputD([
      "Observed start times, one per line or inside log lines (ISO 8601; a time without offset is read as UTC).",
      "ពេលចាប់ផ្តើមដែលបានសង្កេត មួយក្នុងមួយបន្ទាត់ ឬក្នុងបន្ទាត់កំណត់ហេតុ (ISO 8601៖ ពេលគ្មាន offset ត្រូវបានអានជា UTC)។",
    ]),
    ...SCHED.slice(0, 4),
    num("toleranceMinutes", 2, ["A run within this many minutes of a slot matches it.", "ការដំណើរការក្នុងចំនួននាទីនេះនៃរន្ធត្រូវនឹងវា។"], 0, 120),
  ],
  samples: [
    { input: "2026-01-15T07:30:02Z\n2026-01-16T07:30:01Z", schedule: "30 2 * * *", scheduleZone: "America/New_York", hostZone: "UTC" },
    {
      input: "Jan 15 2026-01-15T02:30:00Z cmd\n2026-01-16T02:30:03Z cmd",
      schedule: "30 2 * * *",
      scheduleZone: "America/New_York",
      hostZone: "UTC",
      toleranceMinutes: 1,
    },
  ],
  related: ["cron-time-zone-error-analyzer", "cron-daylight-saving-time-error-analyzer", "cron-execution-delay-analyzer"],
  refs: ["iana-tz", "man-crontab-5"],
  run: (o, text) => {
    const { cron, sz, hz } = schedOf(o);
    const tol = o.int("toleranceMinutes", 2, 0, 120) * 60000;
    const obs: number[] = [];
    for (const l of text.split(/\r\n|\r|\n/).slice(0, 20000)) {
      const m = OBS_RE.exec(l);
      if (!m) continue;
      const t = m[1].replace(" ", "T");
      const ms = Date.parse(/(Z|[+-]\d{2}:?\d{2})$/.test(t) ? (t.length === 16 ? t : t) : `${t}Z`);
      if (Number.isFinite(ms)) obs.push(ms);
      if (obs.length >= 200) break;
    }
    if (obs.length === 0) invalid("no ISO 8601 time found: use lines like 2026-01-15T07:30:02Z");
    const zones = [
      [bilingual("intended", "ដែលចង់បាន"), sz],
      [bilingual("host", "ម៉ាស៊ីន"), hz],
      ["UTC", UTC],
    ] as const;
    const rows = zones.map(([label, z]) => {
      let hit = 0;
      const offs: number[] = [];
      for (const t of obs) {
        const p = runsBefore(cron, t + 1, 1, z)[0];
        if (!p) continue;
        const d = t - p.utc;
        if (d <= tol && d >= -tol) hit += 1;
        else offs.push(Math.round(d / 60000));
      }
      return [
        `${label} (${z.id})`,
        `${hit} / ${obs.length}`,
        offs.length ? `${Math.min(...offs)} .. ${Math.max(...offs)} ${bilingual("min", "នាទី")}` : "-",
      ];
    });
    const best = rows.map((r, i) => ({ i, hit: Number(String(r[1]).split(" ")[0]) })).sort((a, b) => b.hit - a.hit)[0];
    return out(
      [
        `# ${bilingual("Run time against the schedule", "ពេលដំណើរការធៀបនឹងកាលវិភាគ")}`,
        "",
        `${bilingual("Observed runs", "ការដំណើរការដែលបានសង្កេត")}: ${obs.length}; ${bilingual("schedule", "កាលវិភាគ")} \`${o.str("schedule", "")}\``,
        "",
        table(["reading of the schedule", "runs that fit", "distance of the others from the previous slot"], rows),
        "",
        best.hit === obs.length
          ? bilingual(
              `All observed runs fit the schedule read as "${rows[best.i][0]}". That is a likely explanation, not proof.`,
              `ការដំណើរការទាំងអស់ត្រូវនឹងកាលវិភាគដែលអានជា "${rows[best.i][0]}"។ នោះជាការពន្យល់ដែលអាចមាន មិនមែនភស្តុតាងទេ។`,
            )
          : bilingual(
              "No single reading explains all runs: check for a changed schedule, DST changes or several entries.",
              "គ្មានការអានតែមួយពន្យល់ការដំណើរការទាំងអស់ទេ៖ ពិនិត្យកាលវិភាគដែលបានប្តូរ ការប្តូរ DST ឬធាតុច្រើន។",
            ),
      ].join("\n"),
      "cron-time-mismatch.md",
      { observed: obs.length },
      "text/markdown",
    );
  },
});

const dst = tool({
  kh: "ឧបករណ៍វិភាគកំហុសម៉ោងរដូវក្តៅ (DST) របស់ Cron",
  ov: [
    "Lists the runs of a schedule in the next year that a daylight-saving change touches (skipped in the gap, shifted, or repeated in the fold) and matches any text you paste for clock-change clues.",
    "រាយការដំណើរការនៃកាលវិភាគក្នុងឆ្នាំបន្ទាប់ដែលការប្តូរម៉ោងរដូវក្តៅប៉ះពាល់ (រំលងក្នុងគម្លាត ផ្លាស់ទី ឬធ្វើម្តងទៀតក្នុងការបត់) ហើយផ្គូផ្គងអត្ថបទណាមួយដែលអ្នកបិទភ្ជាប់រកតម្រុយការប្តូរនាឡិកា។",
  ],
  use: ["Use it when a job was skipped or ran twice around a clock change.", "ប្រើពេលការងារត្រូវបានរំលង ឬដំណើរការពីរដងជុំវិញការប្តូរនាឡិកា។"],
  limit: ENGINE_LIMIT,
  input: true,
  options: [
    opt("input", "textarea", ["Optional: log or notes that mention the clock change.", "ស្រេចចិត្ត៖ កំណត់ហេតុ ឬកំណត់ចំណាំដែលលើកឡើងការប្តូរនាឡិកា។"], {
      required: false,
    }),
    ...SCHED.slice(0, 3),
    SCHED[4],
    num("days", 366, ["Days to look ahead.", "ចំនួនថ្ងៃដែលមើលទៅមុខ។"], 1, 800),
  ],
  samples: [
    { schedule: "30 2 * * *", scheduleZone: "America/New_York", from: "2026-01-01T00:00:00Z", days: 366 },
    {
      input: "Mar 8 02:30 job did not run, clock jumped from 02:00 to 03:00",
      schedule: "30 1 * * *",
      scheduleZone: "Europe/Berlin",
      from: "2026-01-01T00:00:00Z",
    },
  ],
  related: ["cron-daylight-saving-time-simulator", "cron-time-zone-error-analyzer", "cron-execution-time-mismatch-analyzer"],
  refs: ["iana-tz", "man-crontab-5"],
  run: (o, text) => {
    const cron = cronOf(o.str("schedule", "") ?? "", (o.str("dialect", "unix") ?? "unix") as DialectId);
    const zone = zoneOf(o.str("scheduleZone", "UTC") ?? "UTC");
    const from = fromOf(o);
    const to = from + o.int("days", 366, 1, 800) * 86400000;
    const touched: (string | number)[][] = [];
    let cursor = from;
    let total = 0;
    for (let guard = 0; guard < 20 && cursor < to; guard += 1) {
      const batch = runsAfter(cron, cursor, 500, zone).filter((r) => r.utc <= to);
      if (batch.length === 0) break;
      for (const r of batch) {
        total += 1;
        if (r.flags.length && touched.length < 100) touched.push([isoUtc(r.utc), r.local, r.flags.join(", ")]);
      }
      cursor = batch[batch.length - 1].utc;
      if (batch.length < 500) break;
    }
    const found = text.trim() ? diagnose(text, ["dst"]) : [];
    const EXPL: Record<string, string> = {
      "gap-shifted": bilingual("moved to the end of the gap", "ផ្លាស់ទៅចុងគម្លាត"),
      "gap-after": bilingual("run right after the gap", "ដំណើរការភ្លាមក្រោយគម្លាត"),
      "fold-first": bilingual("first of two occurrences", "ទីមួយក្នុងចំណោមពីរ"),
      "fold-second": bilingual("second occurrence", "ការកើតឡើងទីពីរ"),
    };
    return out(
      [
        `# ${bilingual("Daylight saving time check", "ការត្រួតពិនិត្យម៉ោងរដូវក្តៅ")}`,
        "",
        `${bilingual("Schedule", "កាលវិភាគ")}: \`${o.str("schedule", "")}\` (${zone.id}); ${bilingual("runs examined", "ការដំណើរការដែលបានពិនិត្យ")}: ${total}`,
        "",
        touched.length
          ? table(
              ["instant (UTC)", `local (${zone.id})`, "flag"],
              touched.map((r) => [
                r[0],
                r[1],
                `${r[2]} (${String(r[2])
                  .split(", ")
                  .map((f) => EXPL[f] ?? f)
                  .join("; ")})`,
              ]),
            )
          : bilingual(
              "No run of this schedule falls into a clock change in the period (or the zone has no DST).",
              "គ្មានការដំណើរការណាក្នុងកាលវិភាគនេះធ្លាក់ក្នុងការប្តូរនាឡិកាក្នុងរយៈពេលនោះទេ (ឬល្វែងម៉ោងគ្មាន DST)។",
            ),
        ...(text.trim() ? ["", h2("Clues in your text", "តម្រុយក្នុងអត្ថបទរបស់អ្នក"), "", causesSection(found)] : []),
        "",
        bilingual(
          "The flags show what the schedule engine does with the gap and the fold; Vixie cron, cronie, systemd and Quartz each handle them differently. Run the host in UTC for critical jobs.",
          "ទង់បង្ហាញអ្វីដែលម៉ាស៊ីនកាលវិភាគធ្វើជាមួយគម្លាត និងការបត់៖ Vixie cron cronie systemd និង Quartz ដោះស្រាយខុសគ្នា។ ដំណើរការម៉ាស៊ីនក្នុង UTC សម្រាប់ការងារសំខាន់។",
        ),
      ].join("\n"),
      "cron-dst.md",
      { touched: touched.length },
      "text/markdown",
    );
  },
});

// ------------------------------------------------------------------------------------------------- duplicates
const dupAnalyzer = tool({
  kh: "ឧបករណ៍វិភាគការដំណើរការស្ទួនរបស់ Cron",
  ov: [
    "Finds the same command started twice within a window in a log and lists the usual reasons: the entry in two crontabs, two hosts, two daemons, a DST repeat, a retry or a clock step.",
    "រកពាក្យបញ្ជាដូចគ្នាចាប់ផ្តើមពីរដងក្នុងរយៈពេលក្នុងកំណត់ហេតុ ហើយរាយមូលហេតុធម្មតា៖ ធាតុក្នុង crontab ពីរ ម៉ាស៊ីនពីរ daemon ពីរ ការធ្វើម្តងទៀតនៃ DST ការព្យាយាមឡើងវិញ ឬជំហាននាឡិកា។",
  ],
  use: ["Use it when a job seems to run twice (double emails, double charges).", "ប្រើពេលការងារហាក់ដូចជាដំណើរការពីរដង (អ៊ីមែលទ្វេ ការគិតលុយទ្វេ)។"],
  limit: [DIAG_LIMIT[0], DIAG_LIMIT[1]],
  input: true,
  options: [
    LOG_INPUT,
    YEAR_OPT,
    ZONE_OPT,
    num("windowSec", 90, ["Starts of one command closer than this are suspicious.", "ការចាប់ផ្តើមនៃពាក្យបញ្ជាមួយជិតជាងនេះគួរឲ្យសង្ស័យ។"], 0, 86400),
  ],
  samples: [
    { input: SAMPLE_LOG, year: 2026 },
    {
      input:
        "2026-03-08T07:30:00Z h CRON[1]: (root) CMD (/opt/job)\n2026-03-08T07:30:00Z h CRON[2]: (app) CMD (/opt/job)\nclock jumped by 3600 seconds\n/etc/cron.d/job and crontab -l both define it",
    },
  ],
  related: ["cron-duplicate-execution-detector", "cron-daylight-saving-time-error-analyzer", "cron-job-lock-error-analyzer"],
  refs: REFS,
  run: (o, text) => {
    const { entries } = readLog(o, text);
    const w = o.int("windowSec", 90, 0, 86400) * 1000;
    const by = new Map<string, { t: number; user: string; pid: number | null }[]>();
    for (const e of entries.filter(isStart))
      if (e.t !== null) by.set(runKey(e), [...(by.get(runKey(e)) ?? []), { t: e.t, user: e.user, pid: e.pid }]);
    const rows: (string | number)[][] = [];
    const reasons = new Set<string>();
    for (const [k, v] of by) {
      v.sort((a, b) => a.t - b.t);
      for (let i = 1; i < v.length; i += 1) {
        const d = v[i].t - v[i - 1].t;
        if (d > w) continue;
        rows.push([
          k.slice(0, 60),
          isoZ(v[i - 1].t),
          isoZ(v[i].t),
          `${d / 1000} ${isKh() ? "វិនាទី" : "s"}`,
          `${v[i - 1].user || "-"} / ${v[i].user || "-"}`,
        ]);
        reasons.add(v[i].user !== v[i - 1].user ? "users" : d === 0 ? "same-second" : "close");
      }
    }
    const found = diagnose(text, ["dup"]);
    const why: Record<string, Pair2> = {
      users: [
        "Different users start the same command: it exists in two crontabs (user crontab and /etc/cron.d, or two users).",
        "អ្នកប្រើផ្សេងគ្នាចាប់ផ្តើមពាក្យបញ្ជាដូចគ្នា៖ វាមានក្នុង crontab ពីរ (crontab អ្នកប្រើ និង /etc/cron.d ឬអ្នកប្រើពីរ)។",
      ],
      "same-second": [
        "Two starts in the same second: two entries with the same schedule, or two daemons.",
        "ការចាប់ផ្តើមពីរក្នុងវិនាទីដូចគ្នា៖ ធាតុពីរដែលមានកាលវិភាគដូចគ្នា ឬ daemon ពីរ។",
      ],
      close: [
        "Two starts a few seconds or minutes apart: a retry wrapper, a wrapper that restarts, or a clock step.",
        "ការចាប់ផ្តើមពីរដែលឆ្ងាយពីគ្នាប៉ុន្មានវិនាទី ឬនាទី៖ ស្គ្រីបរុំព្យាយាមឡើងវិញ ស្គ្រីបរុំដែលចាប់ផ្តើមឡើងវិញ ឬជំហាននាឡិកា។",
      ],
    };
    return out(
      [
        `# ${bilingual("Duplicate execution", "ការដំណើរការស្ទួន")}`,
        "",
        rows.length
          ? table(["command", "first", "second", "apart", "users"], rows)
          : bilingual("No duplicate start inside the window in this log.", "គ្មានការចាប់ផ្តើមស្ទួនក្នុងរយៈពេលក្នុងកំណត់ហេតុនេះទេ។"),
        ...(reasons.size
          ? ["", h2("Usual reasons for what was found", "មូលហេតុធម្មតាសម្រាប់អ្វីដែលបានរកឃើញ"), ...[...reasons].map((r) => `- ${pick(why[r])}`)]
          : []),
        ...(found.length ? ["", h2("Clues in your text", "តម្រុយក្នុងអត្ថបទរបស់អ្នក"), "", causesSection(found)] : []),
        "",
        bilingual(
          "Possible reasons only: confirm with grep -r on the script name in /etc/cron* and /var/spool/cron, and on every host.",
          "មូលហេតុដែលអាចមានតែប៉ុណ្ណោះ៖ បញ្ជាក់ដោយ grep -r លើឈ្មោះស្គ្រីបក្នុង /etc/cron* និង /var/spool/cron និងលើគ្រប់ម៉ាស៊ីន។",
        ),
      ].join("\n"),
      "cron-duplicates.md",
      { duplicates: rows.length },
      "text/markdown",
    );
  },
});
type Pair2 = [string, string];

// ------------------------------------------------------------------------------------------------- diagnostic script
const diagScript = scriptTool({
  kh: "ឧបករណ៍បង្កើតស្គ្រីបវិនិច្ឆ័យ Cron",
  ov: [
    "Generates a read-only bash script that collects what is needed to debug a cron job into one protected report file: service status, crontab of a user, /etc/cron.*, file modes, recent syslog lines of the job, time zone and clock, PATH and mail setup. It changes nothing.",
    "បង្កើតស្គ្រីប bash សម្រាប់អានតែ ដែលប្រមូលអ្វីដែលត្រូវការដើម្បីបំបាត់កំហុសការងារ cron ទៅក្នុងឯកសាររបាយការណ៍ដែលការពារមួយ៖ ស្ថានភាពសេវា crontab របស់អ្នកប្រើ /etc/cron.* mode ឯកសារ បន្ទាត់ syslog ថ្មីៗនៃការងារ ល្វែងម៉ោង និងនាឡិកា PATH និងការដំឡើងសំបុត្រ។ វាមិនផ្លាស់ប្តូរអ្វីទេ។",
  ],
  use: [
    "Use it to give support or a colleague everything in one file instead of ten pasted screens.",
    "ប្រើដើម្បីផ្តល់ការគាំទ្រ ឬមិត្តរួមការងារនូវអ្វីៗទាំងអស់ក្នុងឯកសារមួយ ជំនួសអេក្រង់ដែលបិទភ្ជាប់ដប់។",
  ],
  limit: [
    "Text only: nothing is run here. The script runs only read commands (status, list, grep, stat, date); it needs root to read other users' crontabs and logs, and it masks values after password=, token=, secret= and similar before writing, but you must still read the report before sharing it. Debian and RHEL paths are both tried; other systems need adapting. Checked with bash -n; shellcheck was not available.",
    "អត្ថបទប៉ុណ្ណោះ៖ គ្មានអ្វីត្រូវបានដំណើរការនៅទីនេះទេ។ ស្គ្រីបដំណើរការតែពាក្យបញ្ជាអាន (status, list, grep, stat, date)៖ វាត្រូវការ root ដើម្បីអាន crontab និងកំណត់ហេតុរបស់អ្នកប្រើផ្សេង ហើយវាបិទបាំងតម្លៃក្រោម password=, token=, secret= និងស្រដៀងគ្នាមុនសរសេរ ប៉ុន្តែអ្នកត្រូវតែអានរបាយការណ៍មុនចែករំលែក។ ផ្លូវ Debian និង RHEL ត្រូវបានសាកល្បងទាំងពីរ៖ ប្រព័ន្ធផ្សេងត្រូវកែសម្រួល។ ពិនិត្យដោយ bash -n៖ shellcheck មិនមាន។",
  ],
  defaultJob: "cron-diagnose",
  noLock: true,
  options: [
    txt("targetUser", "root", ["User whose crontab to show.", "អ្នកប្រើដែលត្រូវបង្ហាញ crontab របស់គាត់។"]),
    txt("jobPattern", "backup", ["Word to look for in the syslog (the job's script name).", "ពាក្យដែលត្រូវរកក្នុង syslog (ឈ្មោះស្គ្រីបរបស់ការងារ)។"]),
    num("logLines", 200, ["Lines of syslog to scan.", "បន្ទាត់ syslog ដែលត្រូវស្កេន។"], 20, 5000),
  ],
  samples: [{}, { jobName: "diag-report", schedule: "0 6 * * *", targetUser: "deploy", jobPattern: "nightly-sync", logLines: 500 }],
  related: ["cron-troubleshooting-report-generator", "cron-error-analyzer", "cron-job-not-running-analyzer"],
  refs: REFS,
  bash: (o) => {
    const u = (o.str("targetUser", "") ?? "").trim();
    if (!/^[A-Za-z_][A-Za-z0-9_.-]{0,31}$/.test(u)) invalid("targetUser is not a valid user name");
    const pat = oneLine(o.str("jobPattern", "") ?? "", "jobPattern", 80);
    if (!/^[A-Za-z0-9_./ -]{1,80}$/.test(pat))
      invalid("jobPattern may only contain letters, digits, space, dot, slash, dash and underscore");
    const mask =
      "sed -E 's/((pass(word|wd)?|pwd|secret|token|api[_-]?key|access[_-]?key)[[:space:]]*[=:][[:space:]]*)[^[:space:]]+/\\1***/Ig'";
    return [
      `TARGET_USER=${shq(u)}`,
      `PATTERN=${shq(pat)}`,
      `LOG_LINES=${o.int("logLines", 200, 20, 5000)}`,
      'OUT_DIR="$(mktemp -d)"; REPORT="$OUT_DIR/cron-diagnostics.txt"',
      `mask() { ${mask}; }`,
      'section() { printf "\\n===== %s =====\\n" "$1" >> "$REPORT"; }',
      'run() { section "$*"; { "$@" 2>&1 || true; } | mask >> "$REPORT"; }',
      "run date -u",
      "run timedatectl",
      "run uname -a",
      "run id",
      'run sh -c "systemctl status cron crond --no-pager 2>&1 | head -n 25"',
      'run sh -c "pgrep -a cron || pgrep -a crond"',
      'section "crontab of $TARGET_USER"; { crontab -l -u "$TARGET_USER" 2>&1 || true; } | mask >> "$REPORT"',
      'run sh -c "ls -l /etc/crontab /etc/cron.d /etc/cron.daily /etc/cron.hourly /var/spool/cron /var/spool/cron/crontabs 2>&1 | head -n 80"',
      'run sh -c "cat /etc/cron.allow /etc/cron.deny 2>&1 | head -n 40"',
      'section "syslog lines of the job"; { (journalctl -u cron -u crond --no-pager -n "$LOG_LINES" 2>/dev/null || tail -n "$LOG_LINES" /var/log/syslog /var/log/cron 2>/dev/null) | grep -iF -- "$PATTERN" | tail -n 60; } 2>&1 | mask >> "$REPORT" || true',
      'section "recent cron errors"; { (journalctl -u cron -u crond --no-pager -n "$LOG_LINES" 2>/dev/null || tail -n "$LOG_LINES" /var/log/syslog /var/log/cron 2>/dev/null) | grep -Ei "error|insecure|wrong file mode|not allowed|orphan|getpwnam" | tail -n 40; } 2>&1 | mask >> "$REPORT" || true',
      'run sh -c "echo PATH=$PATH; echo SHELL=$SHELL; locale 2>&1 | head -n 3"',
      'run sh -c "df -h / /var /tmp 2>&1; df -i / 2>&1"',
      'run sh -c "command -v sendmail postfix msmtp mail 2>&1; ls /var/mail 2>&1 | head -n 5"',
      'run sh -c "getenforce 2>&1; ausearch -m avc -ts recent 2>&1 | tail -n 10"',
      'chmod 0600 "$REPORT"',
      'log "report written to $REPORT (mode 0600): read it before you share it"',
    ];
  },
});

const report = tool({
  kh: "ឧបករណ៍បង្កើតរបាយការណ៍ដោះស្រាយបញ្ហា Cron",
  ov: [
    "Builds a troubleshooting report to hand over: the symptom, the job, what was matched in your pasted evidence (with line numbers, secrets masked) and a checklist of checks still to do, each marked unverified.",
    "បង្កើតរបាយការណ៍ដោះស្រាយបញ្ហាដើម្បីប្រគល់៖ រោគសញ្ញា ការងារ អ្វីដែលត្រូវគ្នាក្នុងភស្តុតាងដែលអ្នកបិទភ្ជាប់ (ជាមួយលេខបន្ទាត់ អាថ៌កំបាំងត្រូវបានបិទបាំង) និងបញ្ជីត្រួតពិនិត្យដែលនៅសល់ ម្នាក់ៗសម្គាល់ថាមិនទាន់ផ្ទៀងផ្ទាត់។",
  ],
  use: ["Use it for a ticket or a hand-over after an incident.", "ប្រើសម្រាប់សំបុត្របញ្ហា ឬការប្រគល់ក្រោយឧប្បត្តិហេតុ។"],
  limit: DIAG_LIMIT,
  input: true,
  options: [
    opt(
      "input",
      "textarea",
      ["Evidence: log lines, cron mail, crontab, command output.", "ភស្តុតាង៖ បន្ទាត់កំណត់ហេតុ សំបុត្រ cron crontab លទ្ធផលពាក្យបញ្ជា។"],
      { required: true },
    ),
    txt("symptom", "The nightly backup did not run last night", ["What you observed, in one line.", "អ្វីដែលអ្នកបានសង្កេតក្នុងមួយបន្ទាត់។"]),
    txt("jobName", "nightly-backup", ["Job name or script.", "ឈ្មោះការងារ ឬស្គ្រីប។"]),
    txt("host", "web1", ["Host name.", "ឈ្មោះម៉ាស៊ីន។"]),
  ],
  samples: [
    { input: "Jan 15 02:00:01 web1 CRON[812]: (alice) NOT ALLOWED\n/bin/sh: 1: node: not found\nDisk quota exceeded" },
    { input: "WRONG FILE MODE (/etc/cron.d/backup)", symptom: "Backup missing since Monday", jobName: "backup", host: "db2" },
  ],
  related: ["cron-diagnostic-script-generator", "cron-error-analyzer", "cron-monitoring-report-generator"],
  refs: REFS,
  run: (o, text) => {
    const found = diagnose(text, [
      "general",
      "notrun",
      "service",
      "perm",
      "env",
      "path",
      "shell",
      "mode",
      "user",
      "tz",
      "dst",
      "dup",
      "timeout",
      "lock",
      "logging",
      "mail",
      "docker",
      "selinux",
      "k8s",
      "spring",
      "quartz",
    ]);
    const safe = (v: string, n: string) => oneLine(v, n, 200).replace(/[`#|]/g, " ");
    const date = new Date(now()).toISOString().slice(0, 10);
    const checks = [
      ["Is the cron service running?", "សេវា cron កំពុងដំណើរការឬ?"],
      [
        "Is the job in the crontab of the right user (crontab -l -u USER)?",
        "តើការងារស្ថិតក្នុង crontab របស់អ្នកប្រើត្រឹមត្រូវឬ (crontab -l -u USER)?",
      ],
      ["Does the log show the job started (CMD line) at the expected time?", "តើកំណត់ហេតុបង្ហាញថាការងារចាប់ផ្តើម (បន្ទាត់ CMD) នៅពេលរំពឹងឬ?"],
      ["Did the job write an error or exit non-zero? Is output captured?", "តើការងារសរសេរកំហុស ឬចេញមិនសូន្យឬ? តើលទ្ធផលត្រូវបានចាប់ឬ?"],
      ["Time zone and DST: is the schedule read in the zone you intended?", "ល្វែងម៉ោង និង DST៖ តើកាលវិភាគត្រូវបានអានក្នុងល្វែងម៉ោងដែលអ្នកចង់បានឬ?"],
      [
        "Permissions and SELinux: can the job user run the script and write its output?",
        "សិទ្ធិ និង SELinux៖ តើអ្នកប្រើការងារអាចដំណើរការស្គ្រីប និងសរសេរលទ្ធផលឬ?",
      ],
    ];
    return out(
      [
        `# ${bilingual("Cron troubleshooting report", "របាយការណ៍ដោះស្រាយបញ្ហា Cron")}`,
        "",
        `- ${bilingual("Date", "កាលបរិច្ឆេទ")}: ${date}`,
        `- ${bilingual("Host", "ម៉ាស៊ីន")}: ${safe(o.str("host", "") ?? "", "host")}; ${bilingual("job", "ការងារ")}: ${safe(o.str("jobName", "") ?? "", "jobName")}`,
        `- ${bilingual("Symptom", "រោគសញ្ញា")}: ${safe(o.str("symptom", "") ?? "", "symptom")}`,
        "",
        h2("What the evidence shows (pattern matches, not a diagnosis)", "អ្វីដែលភស្តុតាងបង្ហាញ (ការផ្គូផ្គងលំនាំ មិនមែនការធ្វើរោគវិនិច្ឆ័យ)"),
        "",
        causesSection(found),
        "",
        h2("Checks still to do", "ការត្រួតពិនិត្យដែលនៅសល់"),
        ...checks.map((c) => `- [ ] ${pick(c as Pair2)} (${bilingual("unverified", "មិនទាន់ផ្ទៀងផ្ទាត់")})`),
        "",
        bilingual(
          "Everything above is unverified until someone confirms it on the host.",
          "អ្វីៗខាងលើមិនទាន់ផ្ទៀងផ្ទាត់ រហូតដល់មាននរណាបញ្ជាក់លើម៉ាស៊ីន។",
        ),
      ].join("\n"),
      "cron-troubleshooting-report.md",
      { matched: found.length },
      "text/markdown",
    );
  },
});
void safeName;
void diagTool;
void isKh;

export const troubleshootingMore: Record<string, CronTool> = {
  "cron-missing-newline-detector": missingNewline,
  "cron-time-zone-error-analyzer": tzErr,
  "cron-execution-time-mismatch-analyzer": mismatch,
  "cron-daylight-saving-time-error-analyzer": dst,
  "cron-duplicate-execution-analyzer": dupAnalyzer,
  "cron-diagnostic-script-generator": diagScript,
  "cron-troubleshooting-report-generator": report,
};
