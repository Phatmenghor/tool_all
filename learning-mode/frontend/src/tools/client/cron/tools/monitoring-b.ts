/* Cron monitoring and logging, part 2: delay, failure, rate, runtime, missed, duplicate, overlap, long-running, stuck and exit-code analyzers. */
import type { CronTool } from "../core/spec";
import { fence, h2, invalid, isKh, lines, num, opt, out, selD, tool, txt } from "../core/c-kit";
import { bilingual, fmtSeconds, isoZ, pairRuns, parseDuration, statsOf, table, exitOf } from "../core/c-log";
import { CMD_FILTER, LOG_INPUT, LOG_LIMIT, SAMPLE_LOG, YEAR_OPT, ZONE_OPT, isStart, readLog, runKey } from "../core/c-logkit";
import { cronOf, runsAfter, runsBefore, zoneOf } from "../core/c-engine";
import { DIALECT_IDS, type DialectId } from "../core/cron-dialects";
import { MAX_RUNS } from "../core/cron-next";

const BASE = [LOG_INPUT, YEAR_OPT, ZONE_OPT];
const REFS = ["man-cron-8", "man-crontab-5"];
const SCHED = [
  txt("schedule", "30 2 * * *", ["The cron expression the job is supposed to follow.", "កន្សោម cron ដែលការងារត្រូវតាម។"]),
  selD("dialect", DIALECT_IDS, "unix", ["Dialect of the expression.", "Dialect នៃកន្សោម។"]),
  txt("scheduleZone", "UTC", ["IANA time zone the schedule is written in.", "ល្វែងម៉ោង IANA ដែលកាលវិភាគត្រូវបានសរសេរ។"]),
];
const sched = (o: { str: (n: string, d?: string | null) => string | null }) => ({
  cron: cronOf(o.str("schedule", "") ?? "", (o.str("dialect", "unix") ?? "unix") as DialectId),
  zone: zoneOf(o.str("scheduleZone", "UTC") ?? "UTC"),
});

const delay = tool({
  kh: "ឧបករណ៍វិភាគការពន្យារដំណើរការ Cron",
  ov: [
    "Compares when each run actually started with the scheduled time of the expression and reports the delay per run, with the average and the worst delay.",
    "ប្រៀបធៀបពេលដែលការដំណើរការនីមួយៗចាប់ផ្តើមជាក់ស្តែងជាមួយពេលកាលវិភាគនៃកន្សោម ហើយរាយការណ៍ការពន្យារក្នុងមួយការដំណើរការ ជាមួយមធ្យម និងការពន្យារអាក្រក់បំផុត។",
  ],
  use: ["Use it to see whether a busy host or a stuck daemon starts jobs late.", "ប្រើដើម្បីមើលថាម៉ាស៊ីនរវល់ ឬ daemon ជាប់ចាប់ផ្តើមការងារយឺតឬអត់។"],
  limit: [
    LOG_LIMIT[0] +
      " Cron checks once a minute, so a start in the first seconds of the scheduled minute is normal; runs that match no schedule slot within the tolerance are listed separately.",
    LOG_LIMIT[1] +
      " cron ពិនិត្យម្តងក្នុងមួយនាទី ដូច្នេះការចាប់ផ្តើមក្នុងវិនាទីដំបូងនៃនាទីដែលបានកំណត់ជារឿងធម្មតា៖ ការដំណើរការដែលមិនត្រូវនឹងរន្ធកាលវិភាគណាក្នុងកម្រិតអត់ធ្មត់ត្រូវបានរាយដោយឡែក។",
  ],
  input: true,
  options: [
    ...BASE,
    ...SCHED,
    CMD_FILTER,
    num(
      "toleranceSec",
      120,
      ["Largest delay still counted as that scheduled run.", "ការពន្យារធំបំផុតដែលនៅតែរាប់ជាការដំណើរការតាមកាលវិភាគនោះ។"],
      1,
      86400,
    ),
  ],
  samples: [
    {
      input:
        "2026-01-15T02:30:01Z h CRON[1]: (root) CMD (/usr/local/bin/backup.sh)\n2026-01-16T02:30:02Z h CRON[2]: (root) CMD (/usr/local/bin/backup.sh)\n2026-01-17T02:31:40Z h CRON[3]: (root) CMD (/usr/local/bin/backup.sh)",
      schedule: "30 2 * * *",
    },
    {
      input:
        "2026-01-15T10:00:00Z h CRON[1]: (root) CMD (sync)\n2026-01-15T10:15:05Z h CRON[2]: (root) CMD (sync)\n2026-01-15T10:34:00Z h CRON[3]: (root) CMD (other)",
      schedule: "*/15 * * * *",
      command: "sync",
      toleranceSec: 60,
    },
  ],
  related: ["cron-missed-execution-detector", "cron-execution-history-analyzer", "cron-execution-time-mismatch-analyzer"],
  refs: REFS,
  run: (o, text) => {
    const { entries } = readLog(o, text);
    const { cron, zone } = sched(o);
    const f = (o.str("command", "") ?? "").trim().toLowerCase();
    const tol = o.int("toleranceSec", 120, 1, 86400) * 1000;
    const rows: (string | number)[][] = [];
    const delays: number[] = [];
    const stray: string[] = [];
    for (const e of entries.filter(isStart)) {
      if (e.t === null || (f && !runKey(e).toLowerCase().includes(f))) continue;
      const prev = runsBefore(cron, e.t + 1, 1, zone)[0];
      if (!prev || e.t - prev.utc > tol) {
        stray.push(`${isoZ(e.t)}  ${runKey(e).slice(0, 80)}`);
        continue;
      }
      const d = (e.t - prev.utc) / 1000;
      delays.push(d);
      rows.push([isoZ(e.t), isoZ(prev.utc), `${d} ${isKh() ? "វិនាទី" : "s"}`]);
    }
    const st = statsOf(delays);
    return out(
      [
        `# ${bilingual("Start delay against the schedule", "ការពន្យារការចាប់ផ្តើមធៀបនឹងកាលវិភាគ")}`,
        "",
        `${bilingual("Schedule", "កាលវិភាគ")}: ${o.str("schedule", "")} (${zone.id})`,
        `${bilingual("Matched runs", "ការដំណើរការដែលត្រូវគ្នា")}: ${delays.length}; ${bilingual("average delay", "ការពន្យារជាមធ្យម")}: ${delays.length ? fmtSeconds(st.mean) : "-"}; ${bilingual("worst", "អាក្រក់បំផុត")}: ${delays.length ? fmtSeconds(st.max) : "-"}`,
        "",
        rows.length
          ? table(["actual start (UTC)", "scheduled (UTC)", "delay"], rows)
          : bilingual("No run matched the schedule.", "គ្មានការដំណើរការត្រូវនឹងកាលវិភាគទេ។"),
        ...(stray.length
          ? ["", h2("Starts that do not match the schedule", "ការចាប់ផ្តើមដែលមិនត្រូវនឹងកាលវិភាគ"), fence(stray.slice(0, 50).join("\n"))]
          : []),
      ].join("\n"),
      "cron-delay.md",
      { matched: delays.length },
      "text/markdown",
    );
  },
});

// ------------------------------------------------------------------------------------------------- exit codes
interface Code {
  n: number;
  en: string;
  kh: string;
  check: [string, string];
}
const SIG = (n: number, name: string, en: string, kh: string, en2: string, kh2: string): Code => ({
  n: 128 + n,
  en: `Killed by signal ${n} (${name}). ${en}`,
  kh: `ត្រូវបានសម្លាប់ដោយសញ្ញា ${n} (${name})។ ${kh}`,
  check: [en2, kh2],
});
export const EXIT_CODES: Code[] = [
  {
    n: 0,
    en: "Success.",
    kh: "ជោគជ័យ។",
    check: [
      "Nothing to fix. If output is still wrong, the job may ignore its own errors.",
      "គ្មានអ្វីត្រូវជួសជុលទេ។ បើលទ្ធផលនៅតែខុស ការងារអាចមិនអើពើនឹងកំហុសរបស់ខ្លួន។",
    ],
  },
  {
    n: 1,
    en: "General error: the most common failure code of scripts and tools.",
    kh: "កំហុសទូទៅ៖ កូដបរាជ័យញឹកញាប់បំផុតរបស់ស្គ្រីប និងឧបករណ៍។",
    check: ["Run the command by hand with env -i and read its message.", "ដំណើរការពាក្យបញ្ជាដោយដៃជាមួយ env -i ហើយអានសាររបស់វា។"],
  },
  {
    n: 2,
    en: "Misuse of a shell built-in or wrong arguments (also what grep and many tools return for an error).",
    kh: "ការប្រើ shell built-in ខុស ឬអាគុយម៉ង់ខុស (ក៏ជាអ្វីដែល grep និងឧបករណ៍ជាច្រើនត្រឡប់ពេលមានកំហុស)។",
    check: [
      "Check the arguments and the quoting of the crontab line, especially % characters.",
      "ពិនិត្យអាគុយម៉ង់ និងសញ្ញាសម្រង់នៃបន្ទាត់ crontab ជាពិសេសតួ %។",
    ],
  },
  {
    n: 64,
    en: "sysexits EX_USAGE: command line usage error.",
    kh: "sysexits EX_USAGE៖ កំហុសក្នុងការប្រើបន្ទាត់ពាក្យបញ្ជា។",
    check: ["Check the options the tool accepts.", "ពិនិត្យជម្រើសដែលឧបករណ៍ទទួល។"],
  },
  {
    n: 65,
    en: "sysexits EX_DATAERR: input data was wrong.",
    kh: "sysexits EX_DATAERR៖ ទិន្នន័យបញ្ចូលខុស។",
    check: ["Check the input file the job reads.", "ពិនិត្យឯកសារបញ្ចូលដែលការងារអាន។"],
  },
  {
    n: 66,
    en: "sysexits EX_NOINPUT: input file missing or unreadable.",
    kh: "sysexits EX_NOINPUT៖ ឯកសារបញ្ចូលបាត់ ឬអានមិនបាន។",
    check: ["Check that the file exists and the cron user can read it.", "ពិនិត្យថាឯកសារមាន ហើយអ្នកប្រើ cron អាចអានវា។"],
  },
  {
    n: 69,
    en: "sysexits EX_UNAVAILABLE: a required service is unavailable.",
    kh: "sysexits EX_UNAVAILABLE៖ សេវាដែលត្រូវការមិនអាចប្រើបាន។",
    check: ["Check the network and the service the job depends on.", "ពិនិត្យបណ្តាញ និងសេវាដែលការងារពឹងលើ។"],
  },
  {
    n: 73,
    en: "sysexits EX_CANTCREAT: cannot create an output file.",
    kh: "sysexits EX_CANTCREAT៖ មិនអាចបង្កើតឯកសារលទ្ធផល។",
    check: ["Check free space and directory permissions.", "ពិនិត្យទំហំទំនេរ និងសិទ្ធិថត។"],
  },
  {
    n: 75,
    en: "sysexits EX_TEMPFAIL: temporary failure, try again later.",
    kh: "sysexits EX_TEMPFAIL៖ បរាជ័យបណ្តោះអាសន្ន សូមព្យាយាមម្តងទៀតពេលក្រោយ។",
    check: ["A retry may succeed.", "ការព្យាយាមឡើងវិញអាចជោគជ័យ។"],
  },
  {
    n: 77,
    en: "sysexits EX_NOPERM: permission denied.",
    kh: "sysexits EX_NOPERM៖ បដិសេធសិទ្ធិ។",
    check: ["Check the user, file mode and SELinux/AppArmor.", "ពិនិត្យអ្នកប្រើ file mode និង SELinux/AppArmor។"],
  },
  {
    n: 78,
    en: "sysexits EX_CONFIG: configuration error.",
    kh: "sysexits EX_CONFIG៖ កំហុសការកំណត់។",
    check: ["Check the tool's configuration file.", "ពិនិត្យឯកសារកំណត់របស់ឧបករណ៍។"],
  },
  {
    n: 124,
    en: "GNU timeout: the command ran longer than the limit and was stopped.",
    kh: "GNU timeout៖ ពាក្យបញ្ជាដំណើរការយូរជាងដែនកំណត់ ហើយត្រូវបានបញ្ឈប់។",
    check: ["Raise the timeout or find why the job is slow.", "បង្កើនពេល timeout ឬរកមូលហេតុដែលការងារយឺត។"],
  },
  {
    n: 125,
    en: "GNU timeout itself failed, or docker run failed before the container started.",
    kh: "GNU timeout ខ្លួនឯងបរាជ័យ ឬ docker run បរាជ័យមុន container ចាប់ផ្តើម។",
    check: ["Read the message printed just before the exit.", "អានសារដែលបោះពុម្ពមុនពេលចេញ។"],
  },
  {
    n: 126,
    en: "Command found but not executable (permission or a directory).",
    kh: "រកឃើញពាក្យបញ្ជា ប៉ុន្តែមិនអាចប្រតិបត្តិ (សិទ្ធិ ឬជាថត)។",
    check: ["chmod +x the script; check noexec mounts and the shebang line.", "chmod +x ស្គ្រីប៖ ពិនិត្យ mount noexec និងបន្ទាត់ shebang។"],
  },
  {
    n: 127,
    en: "Command not found: classic cron PATH problem.",
    kh: "រកពាក្យបញ្ជាមិនឃើញ៖ បញ្ហា PATH បុរាណរបស់ cron។",
    check: ["Use absolute paths or set PATH at the top of the crontab.", "ប្រើផ្លូវដាច់ខាត ឬកំណត់ PATH នៅខាងលើ crontab។"],
  },
  {
    n: 128,
    en: "Invalid argument to exit.",
    kh: "អាគុយម៉ង់មិនត្រឹមត្រូវចំពោះ exit។",
    check: ["Check the script's exit statements.", "ពិនិត្យសេចក្តីថ្លែង exit របស់ស្គ្រីប។"],
  },
  SIG(
    1,
    "SIGHUP",
    "The terminal or parent went away.",
    "ស្ថានីយ ឬដំណើរការមេបាត់។",
    "Use nohup or a service unit for long jobs.",
    "ប្រើ nohup ឬ service unit សម្រាប់ការងារវែង។",
  ),
  SIG(
    2,
    "SIGINT",
    "Interrupted (Ctrl-C).",
    "ត្រូវបានរំខាន (Ctrl-C)។",
    "Someone interrupted it, or a supervisor did.",
    "មានអ្នករំខានវា ឬអ្នកត្រួតពិនិត្យ។",
  ),
  SIG(
    6,
    "SIGABRT",
    "The program aborted (assertion, memory corruption).",
    "កម្មវិធីបោះបង់ (assertion អង្គចងចាំខូច)។",
    "Look for a core dump or the program's own log.",
    "រក core dump ឬកំណត់ហេតុរបស់កម្មវិធីខ្លួនឯង។",
  ),
  SIG(
    9,
    "SIGKILL",
    "Cannot be caught: often the out-of-memory killer, an administrator, or a timeout with kill -9.",
    "មិនអាចចាប់បាន៖ ជារឿយៗជា out-of-memory killer អ្នកគ្រប់គ្រង ឬ timeout ជាមួយ kill -9។",
    "Check dmesg and journalctl -k for 'Out of memory' and the job's memory use.",
    "ពិនិត្យ dmesg និង journalctl -k រក 'Out of memory' និងការប្រើអង្គចងចាំរបស់ការងារ។",
  ),
  SIG(
    11,
    "SIGSEGV",
    "Segmentation fault in the program.",
    "កំហុស segmentation ក្នុងកម្មវិធី។",
    "A bug or a broken library: update or report it.",
    "កំហុស ឬ library ខូច៖ អាប់ដេត ឬរាយការណ៍។",
  ),
  SIG(
    13,
    "SIGPIPE",
    "Wrote to a pipe whose reader had closed (for example | head).",
    "សរសេរទៅ pipe ដែលអ្នកអានបានបិទ (ឧទាហរណ៍ | head)។",
    "Often harmless; with set -o pipefail it fails the job.",
    "ជារឿយៗគ្មានគ្រោះថ្នាក់៖ ជាមួយ set -o pipefail វាធ្វើឲ្យការងារបរាជ័យ។",
  ),
  SIG(
    15,
    "SIGTERM",
    "Asked to stop: shutdown, service stop, timeout or container stop.",
    "ត្រូវបានស្នើឲ្យឈប់៖ ការបិទ ការបញ្ឈប់សេវា timeout ឬការបញ្ឈប់ container។",
    "Check what stopped it and whether the job handles the signal.",
    "ពិនិត្យអ្វីដែលបញ្ឈប់វា និងថាការងារដោះស្រាយសញ្ញាឬអត់។",
  ),
  {
    n: 255,
    en: "Exit status out of range, or ssh/scp failed to connect or authenticate.",
    kh: "exit status ក្រៅជួរ ឬ ssh/scp តភ្ជាប់ ឬផ្ទៀងផ្ទាត់មិនបាន។",
    check: ["For ssh, run it by hand with -v and BatchMode=yes.", "សម្រាប់ ssh ដំណើរការដោយដៃជាមួយ -v និង BatchMode=yes។"],
  },
];

const codeInfo = (n: number): Code | null => EXIT_CODES.find((c) => c.n === n) ?? null;

const exitTool = tool({
  kh: "ឧបករណ៍វិភាគ Exit Code របស់ការងារ Cron",
  ov: [
    "Explains exit codes: paste numbers, 0x00 style wait statuses or log lines with exit status, and get the usual meaning (126, 127, 137, 143 ...), the signal behind 128+n and what to check.",
    "ពន្យល់ exit code៖ បិទភ្ជាប់លេខ wait status បែប 0x00 ឬបន្ទាត់កំណត់ហេតុដែលមាន exit status ហើយទទួលអត្ថន័យធម្មតា (126, 127, 137, 143 ...) សញ្ញាដែលនៅពីក្រោយ 128+n និងអ្វីដែលត្រូវពិនិត្យ។",
  ],
  use: ["Use it when cron mail or a log only says 'exit status 127'.", "ប្រើពេលសំបុត្រ cron ឬកំណត់ហេតុនិយាយតែ 'exit status 127'។"],
  limit: [
    "A code has no universal meaning: the table lists the common POSIX, shell, GNU timeout, sysexits and signal conventions, but a program may use its own codes. The explanation lists possible causes, never a certain one.",
    "កូដមិនមានអត្ថន័យសកលទេ៖ តារាងរាយអនុសញ្ញា POSIX, shell, GNU timeout, sysexits និងសញ្ញាទូទៅ ប៉ុន្តែកម្មវិធីអាចប្រើកូដផ្ទាល់ខ្លួន។ ការពន្យល់រាយមូលហេតុដែលអាចមាន មិនដែលជាមូលហេតុដែលប្រាកដទេ។",
  ],
  input: true,
  options: [
    opt(
      "input",
      "textarea",
      [
        "Exit codes (numbers or 0x0100 style), or log lines that contain 'exit status N'.",
        "exit code (លេខ ឬបែប 0x0100) ឬបន្ទាត់កំណត់ហេតុដែលមាន 'exit status N'។",
      ],
      { required: true },
    ),
  ],
  samples: [
    { input: "127\n137\n0" },
    { input: "Jan 15 04:00:02 web1 CRON[2401]: (CRON) error (grandchild #2402 failed with exit status 126)\nstatus 0x0100\n143" },
  ],
  related: ["cron-job-failure-analyzer", "cron-command-not-found-analyzer", "cron-error-analyzer"],
  refs: REFS,
  run: (_o, text) => {
    const seen = new Map<number, number>();
    for (const l of lines(text, 5000)) {
      const t = l.trim();
      let v: number | null = null;
      if (/^(0x[0-9a-f]+|\d{1,5})$/i.test(t)) v = t.toLowerCase().startsWith("0x") ? parseInt(t, 16) : Number(t);
      else v = exitOf(t);
      if (v === null || !Number.isFinite(v)) continue;
      if (v >= 256 && v % 256 === 0 && v < 65536) v = v / 256;
      if (v > 255) continue;
      seen.set(v, (seen.get(v) ?? 0) + 1);
    }
    if (seen.size === 0) invalid("no exit code found: give numbers or lines with 'exit status N'");
    const rows = [...seen]
      .sort((a, b) => a[0] - b[0])
      .map(([n, c]) => {
        const i = codeInfo(n);
        const meaning = i
          ? isKh()
            ? i.kh
            : i.en
          : n > 128 && n < 160
            ? bilingual(`Killed by signal ${n - 128}.`, `ត្រូវបានសម្លាប់ដោយសញ្ញា ${n - 128}។`)
            : bilingual("No common convention: it is defined by the program itself.", "គ្មានអនុសញ្ញាទូទៅទេ៖ វាត្រូវបានកំណត់ដោយកម្មវិធីខ្លួនឯង។");
        return [
          n,
          c,
          meaning,
          i ? (isKh() ? i.check[1] : i.check[0]) : bilingual("Read the program's documentation.", "អានឯកសាររបស់កម្មវិធី។"),
        ];
      });
    return out(
      [`# ${bilingual("Exit codes", "កូដចេញ (exit code)")}`, "", table(["code", "times", "possible meaning", "what to check"], rows)].join(
        "\n",
      ),
      "exit-codes.md",
      { codes: rows.length },
      "text/markdown",
    );
  },
});

// ------------------------------------------------------------------------------------------------- failures and rates
const failure = tool({
  kh: "ឧបករណ៍វិភាគការបរាជ័យរបស់ការងារ Cron",
  ov: [
    "Finds failed runs in a log (error lines, failed exit statuses, FAILED lines of wrapper scripts), groups them by job and exit code and gives the failure share of all starts.",
    "រកការដំណើរការដែលបរាជ័យក្នុងកំណត់ហេតុ (បន្ទាត់កំហុស exit status បរាជ័យ បន្ទាត់ FAILED របស់ស្គ្រីបរុំ) ដាក់ជាក្រុមតាមការងារ និង exit code ហើយផ្តល់ចំណែកបរាជ័យនៃការចាប់ផ្តើមទាំងអស់។",
  ],
  use: ["Use it to find which job fails most and with which code.", "ប្រើដើម្បីរកថាការងារណាបរាជ័យច្រើនបំផុត និងជាមួយកូដអ្វី។"],
  limit: LOG_LIMIT,
  input: true,
  options: BASE,
  samples: [
    { input: SAMPLE_LOG, year: 2026 },
    {
      input:
        "2026-01-15T01:00:00Z backup start\n2026-01-15T01:05:00Z backup done, exit code 0\n2026-01-16T01:00:00Z backup start\n2026-01-16T01:00:30Z backup FAILED at line 7 (exit 1)\n2026-01-17T01:00:00Z backup start\n2026-01-17T01:00:10Z backup FAILED at line 7 (exit 127)",
    },
  ],
  related: ["cron-job-exit-code-analyzer", "cron-job-failure-rate-calculator", "cron-error-log-extractor"],
  refs: REFS,
  run: (o, text) => {
    const { entries } = readLog(o, text);
    const starts = entries.filter(isStart).length;
    const fails = entries.filter(
      (e) =>
        e.kind === "wrapper-fail" || (e.exit !== null && e.exit !== 0 && (e.kind === "error" || e.kind === "end" || e.kind === "mail")),
    );
    const by = new Map<string, { n: number; first: number | null; last: number | null }>();
    for (const e of fails) {
      const k = `${e.job || e.user || "-"}\t${e.exit ?? "?"}`;
      const g = by.get(k) ?? { n: 0, first: e.t, last: e.t };
      g.n += 1;
      if (e.t !== null) {
        g.first = g.first === null ? e.t : Math.min(g.first, e.t);
        g.last = g.last === null ? e.t : Math.max(g.last, e.t);
      }
      by.set(k, g);
    }
    const rows = [...by]
      .sort((a, b) => b[1].n - a[1].n)
      .map(([k, g]) => {
        const [job, code] = k.split("\t");
        return [
          job,
          code,
          g.n,
          isoZ(g.first),
          isoZ(g.last),
          (codeInfo(Number(code)) ? (isKh() ? codeInfo(Number(code))!.kh : codeInfo(Number(code))!.en) : "-").slice(0, 70),
        ];
      });
    return out(
      [
        `# ${bilingual("Failed runs", "ការដំណើរការដែលបរាជ័យ")}`,
        "",
        `${bilingual("Starts", "ការចាប់ផ្តើម")}: ${starts}; ${bilingual("failure lines", "បន្ទាត់បរាជ័យ")}: ${fails.length}${starts ? ` (${Math.round((fails.length / starts) * 1000) / 10}%)` : ""}`,
        "",
        rows.length
          ? table(["job or user", "exit", "count", "first", "last", "usual meaning"], rows)
          : bilingual("No failure line found.", "រកមិនឃើញបន្ទាត់បរាជ័យទេ។"),
        "",
        bilingual(
          "Plain cron does not log exit codes: this is only as complete as the log.",
          "cron ធម្មតាមិនកត់ត្រា exit code ទេ៖ នេះពេញលេញតែតាមកំណត់ហេតុប៉ុណ្ណោះ។",
        ),
      ].join("\n"),
      "cron-failures.md",
      { failures: fails.length },
      "text/markdown",
    );
  },
});

/** Wilson score interval for a proportion (95%). */
export function wilson(successes: number, n: number): [number, number] {
  if (n === 0) return [0, 1];
  const z = 1.959964;
  const p = successes / n;
  const d = 1 + (z * z) / n;
  const c = p + (z * z) / (2 * n);
  const m = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [Math.max(0, (c - m) / d), Math.min(1, (c + m) / d)];
}

const pct = (x: number, d = 2) => `${(x * 100).toFixed(d)}%`;
const RATE_OPTS = [
  opt(
    "input",
    "textarea",
    [
      "Optional: a log with start and done/FAILED lines; leave empty to use the numbers below.",
      "ស្រេចចិត្ត៖ កំណត់ហេតុដែលមានបន្ទាត់ start និង done/FAILED៖ ទុកទទេដើម្បីប្រើលេខខាងក្រោម។",
    ],
    { required: false },
  ),
  YEAR_OPT,
  ZONE_OPT,
  num("runs", 1000, ["Total runs (used when the text box is empty).", "ចំនួនការដំណើរការសរុប (ប្រើពេលប្រអប់អត្ថបទទទេ)។"], 1, 1_000_000_000),
  num("failures", 7, ["Failed runs (used when the text box is empty).", "ការដំណើរការដែលបរាជ័យ (ប្រើពេលប្រអប់អត្ថបទទទេ)។"], 0, 1_000_000_000),
  num(
    "runsPerDay",
    24,
    ["How many runs per day the schedule makes (for the projection).", "ចំនួនដងក្នុងមួយថ្ងៃដែលកាលវិភាគដំណើរការ (សម្រាប់ការព្យាករណ៍)។"],
    0,
    100_000,
  ),
];
function counts(o: Parameters<typeof readLog>[0], text: string): { runs: number; failures: number; fromLog: boolean } {
  if (text.trim()) {
    const { entries } = readLog(o, text);
    const p = pairRuns(entries);
    const runs = p.length;
    if (runs === 0) invalid("no job start found in the log");
    return { runs, failures: p.filter((x) => x.failed).length, fromLog: true };
  }
  const runs = o.int("runs", 1000, 1, 1_000_000_000);
  const failures = o.int("failures", 7, 0, 1_000_000_000);
  if (failures > runs) invalid("failures cannot be more than runs");
  return { runs, failures, fromLog: false };
}
const rateTool = (kind: "success" | "failure") => {
  const s = kind === "success";
  return tool({
    kh: s ? "ឧបករណ៍គណនាអត្រាជោគជ័យរបស់ការងារ Cron" : "ឧបករណ៍គណនាអត្រាបរាជ័យរបស់ការងារ Cron",
    ov: s
      ? [
          "Calculates the success rate from run counts or from a log, with a 95% confidence interval and the number of failures per month it implies.",
          "គណនាអត្រាជោគជ័យពីចំនួនការដំណើរការ ឬពីកំណត់ហេតុ ជាមួយចន្លោះទំនុកចិត្ត 95% និងចំនួនបរាជ័យក្នុងមួយខែដែលវាបញ្ជាក់។",
        ]
      : [
          "Calculates the failure rate, the average number of runs between failures and the failures to expect per month, with a 95% confidence interval.",
          "គណនាអត្រាបរាជ័យ ចំនួនមធ្យមនៃការដំណើរការរវាងបរាជ័យ និងចំនួនបរាជ័យដែលត្រូវរំពឹងក្នុងមួយខែ ជាមួយចន្លោះទំនុកចិត្ត 95%។",
        ],
    use: s
      ? ["Use it to report job reliability or check a target such as 99.5%.", "ប្រើដើម្បីរាយការណ៍ភាពអាចទុកចិត្តបានរបស់ការងារ ឬពិនិត្យគោលដៅដូច 99.5%។"]
      : [
          "Use it to size alerts: how many failures per month are normal for this job.",
          "ប្រើដើម្បីកំណត់ទំហំការជូនដំណឹង៖ ចំនួនបរាជ័យប៉ុនណាក្នុងមួយខែជារឿងធម្មតាសម្រាប់ការងារនេះ។",
        ],
    limit: [
      "An estimate from the sample you give; with few runs the interval is wide and says so. It assumes runs are independent, which is false when failures come in bursts (an outage).",
      "ការប៉ាន់ស្មានពីគំរូដែលអ្នកផ្តល់៖ ជាមួយការដំណើរការតិច ចន្លោះធំ ហើយបង្ហាញបែបនោះ។ វាសន្មតថាការដំណើរការឯករាជ្យ ដែលមិនពិតពេលបរាជ័យមកជាក្រុម (ការដាច់)។",
    ],
    input: true,
    options: s ? [...RATE_OPTS, num("target", 99.5, ["Target success rate in percent.", "អត្រាជោគជ័យគោលដៅជាភាគរយ។"], 0, 100)] : RATE_OPTS,
    samples: [
      {},
      {
        input:
          "2026-01-15T01:00:00Z backup start\n2026-01-15T01:05:00Z backup done, exit code 0\n2026-01-16T01:00:00Z backup start\n2026-01-16T01:00:30Z backup FAILED at line 7 (exit 1)",
        ...(s ? { target: 99 } : {}),
      },
    ],
    related: s
      ? ["cron-job-failure-rate-calculator", "cron-job-failure-analyzer", "cron-monitoring-report-generator"]
      : ["cron-job-success-rate-calculator", "cron-job-failure-analyzer", "cron-job-exit-code-analyzer"],
    refs: REFS,
    run: (o, text) => {
      const c = counts(o, text);
      const ok = c.runs - c.failures;
      const [lo, hi] = wilson(ok, c.runs);
      const perDay = o.num("runsPerDay", 24, 0, 100_000);
      const target = s ? o.num("target", 99.5, 0, 100) / 100 : 0;
      const lines2 = [
        `# ${s ? bilingual("Success rate", "អត្រាជោគជ័យ") : bilingual("Failure rate", "អត្រាបរាជ័យ")}`,
        "",
        `- ${bilingual("Runs", "ការដំណើរការ")}: ${c.runs}${c.fromLog ? ` (${bilingual("from the log", "ពីកំណត់ហេតុ")})` : ""}; ${bilingual("failed", "បរាជ័យ")}: ${c.failures}; ${bilingual("succeeded", "ជោគជ័យ")}: ${ok}`,
        s
          ? `- ${bilingual("Success rate", "អត្រាជោគជ័យ")}: ${pct(ok / c.runs)} (95%: ${pct(lo)} .. ${pct(hi)})`
          : `- ${bilingual("Failure rate", "អត្រាបរាជ័យ")}: ${pct(c.failures / c.runs)} (95%: ${pct(1 - hi)} .. ${pct(1 - lo)})`,
        `- ${bilingual("Runs per failure", "ការដំណើរការក្នុងមួយបរាជ័យ")}: ${c.failures ? Math.round(c.runs / c.failures) : bilingual("no failure yet", "មិនទាន់មានបរាជ័យ")}`,
      ];
      if (perDay > 0)
        lines2.push(
          `- ${bilingual("Expected failures in 30 days", "បរាជ័យដែលរំពឹងក្នុង 30 ថ្ងៃ")}: ${((c.failures / c.runs) * perDay * 30).toFixed(1)} ${bilingual(`(at ${perDay} runs per day)`, `(នៅ ${perDay} ដងក្នុងមួយថ្ងៃ)`)}`,
        );
      if (s)
        lines2.push(
          `- ${bilingual("Target", "គោលដៅ")} ${pct(target, 1)}: ${ok / c.runs >= target ? bilingual("met by the observed rate", "សម្រេចដោយអត្រាដែលបានសង្កេត") : bilingual("NOT met", "មិនសម្រេច")}${lo < target && ok / c.runs >= target ? `; ${bilingual("but the lower bound is below it: too few runs to be sure", "ប៉ុន្តែដែនកំណត់ក្រោមទាបជាងវា៖ ការដំណើរការតិចពេកមិនអាចប្រាកដ")}` : ""}`,
        );
      return out(lines2.join("\n"), "cron-rate.md", { runs: c.runs, failures: c.failures }, "text/markdown");
    },
  });
};

const runtimeCalc = tool({
  kh: "ឧបករណ៍គណនារយៈពេលដំណើរការរបស់ការងារ Cron",
  ov: [
    "Calculates statistics from a list of job durations (90s, 1m30s, 00:01:30, 1500ms): count, total, shortest, average, median, 95th percentile, longest and a suggested timeout.",
    "គណនាស្ថិតិពីបញ្ជីរយៈពេលការងារ (90s, 1m30s, 00:01:30, 1500ms)៖ ចំនួន សរុប ខ្លីបំផុត មធ្យម មធ្យមភាគ ភាគរយទី 95 វែងបំផុត និង timeout ដែលបានណែនាំ។",
  ],
  use: [
    "Use it to choose a timeout and to check that the schedule leaves room for the job.",
    "ប្រើដើម្បីជ្រើសរើស timeout និងពិនិត្យថាកាលវិភាគទុកកន្លែងសម្រាប់ការងារ។",
  ],
  limit: [
    "The suggested timeout is max(2 x p95, 1.5 x longest): a starting point, not a measurement of what the job may need on a bad day. A duration that cannot be read stops the run with the line number.",
    "timeout ដែលបានណែនាំគឺ max(2 x p95, 1.5 x វែងបំផុត)៖ ចំណុចចាប់ផ្តើម មិនមែនការវាស់អ្វីដែលការងារអាចត្រូវការនៅថ្ងៃអាក្រក់ទេ។ រយៈពេលដែលមិនអាចអានបានបញ្ឈប់ការដំណើរការជាមួយលេខបន្ទាត់។",
  ],
  input: true,
  options: [
    opt(
      "input",
      "textarea",
      ["One duration per line: 90, 90s, 1m30s, 1h2m, 250ms or 00:01:30.", "រយៈពេលមួយក្នុងមួយបន្ទាត់៖ 90, 90s, 1m30s, 1h2m, 250ms ឬ 00:01:30។"],
      { required: true },
    ),
    txt("interval", "", [
      "Schedule interval, for example 15m (optional): checks that the longest run fits.",
      "ចន្លោះកាលវិភាគ ឧទាហរណ៍ 15m (ស្រេចចិត្ត)៖ ពិនិត្យថាការដំណើរការវែងបំផុតសមនឹងវា។",
    ]),
  ],
  samples: [{ input: "45s\n1m10s\n52\n00:01:05\n3m" }, { input: "250ms\n900ms\n1.2s\n40s", interval: "1m" }],
  related: ["cron-execution-duration-analyzer", "cron-long-running-job-detector", "cron-job-timeout-generator"],
  refs: REFS,
  run: (o, text) => {
    const vals: number[] = [];
    lines(text, 100_000).forEach((l, i) => {
      const v = parseDuration(l);
      if (v === null) invalid(`line ${i + 1} is not a duration: "${l.trim().slice(0, 40)}"`);
      vals.push(v as number);
    });
    const st = statsOf(vals);
    const total = vals.reduce((a, b) => a + b, 0);
    const timeout = Math.ceil(Math.max(st.p95 * 2, st.max * 1.5));
    const iv = (o.str("interval", "") ?? "").trim() ? parseDuration(o.str("interval", "") ?? "") : null;
    if ((o.str("interval", "") ?? "").trim() && iv === null) invalid("interval is not a duration");
    return out(
      [
        `# ${bilingual("Job runtime", "រយៈពេលដំណើរការរបស់ការងារ")}`,
        "",
        table(
          ["measure", "value"],
          [
            [bilingual("runs", "ការដំណើរការ"), st.n],
            [bilingual("total", "សរុប"), fmtSeconds(total)],
            [bilingual("shortest", "ខ្លីបំផុត"), fmtSeconds(st.min)],
            [bilingual("average", "មធ្យម"), fmtSeconds(st.mean)],
            [bilingual("median", "មធ្យមភាគ"), fmtSeconds(st.p50)],
            ["p95", fmtSeconds(st.p95)],
            [bilingual("longest", "វែងបំផុត"), fmtSeconds(st.max)],
            [bilingual("suggested timeout", "timeout ដែលបានណែនាំ"), fmtSeconds(timeout)],
          ],
        ),
        ...(iv !== null
          ? [
              "",
              iv > st.max
                ? bilingual(
                    `The longest run (${fmtSeconds(st.max)}) fits inside the interval (${fmtSeconds(iv)}).`,
                    `ការដំណើរការវែងបំផុត (${fmtSeconds(st.max)}) សមក្នុងចន្លោះ (${fmtSeconds(iv)})។`,
                  )
                : bilingual(
                    `WARNING: the longest run (${fmtSeconds(st.max)}) is not shorter than the interval (${fmtSeconds(iv)}): runs can overlap. Use a lock.`,
                    `ការព្រមាន៖ ការដំណើរការវែងបំផុត (${fmtSeconds(st.max)}) មិនខ្លីជាងចន្លោះ (${fmtSeconds(iv)}) ទេ៖ ការដំណើរការអាចជាន់គ្នា។ ប្រើសោ។`,
                  ),
            ]
          : []),
      ].join("\n"),
      "cron-runtime.md",
      { runs: st.n },
      "text/markdown",
    );
  },
});

// ------------------------------------------------------------------------------------------------- detectors
const missed = tool({
  kh: "ឧបករណ៍រកការដំណើរការ Cron ដែលខកខាន",
  ov: [
    "Computes the runs a schedule should have made between the first and last log time and lists the ones with no matching start in the log, plus starts that match no scheduled time.",
    "គណនាការដំណើរការដែលកាលវិភាគគួរបានធ្វើរវាងពេលដំបូង និងចុងក្រោយនៃកំណត់ហេតុ ហើយរាយការដំណើរការដែលគ្មានការចាប់ផ្តើមត្រូវគ្នាក្នុងកំណត់ហេតុ បូកការចាប់ផ្តើមដែលមិនត្រូវនឹងពេលកាលវិភាគណា។",
  ],
  use: [
    "Use it to prove that a job did not run at some times (reboot, daemon down, wrong schedule).",
    "ប្រើដើម្បីបញ្ជាក់ថាការងារមិនបានដំណើរការនៅពេលខ្លះ (reboot, daemon ដាច់ កាលវិភាគខុស)។",
  ],
  limit: [
    LOG_LIMIT[0] +
      " It can only judge the time covered by the pasted log, and only if the log is complete: a rotated or filtered log looks like missed runs. At most 1,000 expected runs are compared.",
    LOG_LIMIT[1] +
      " វាអាចវិនិច្ឆ័យបានតែពេលដែលកំណត់ហេតុដែលបិទភ្ជាប់គ្របដណ្តប់ ហើយតែពេលកំណត់ហេតុពេញលេញ៖ កំណត់ហេតុដែលបង្វិល ឬចម្រោះមើលទៅដូចការដំណើរការខកខាន។ ប្រៀបធៀបការដំណើរការដែលរំពឹងយ៉ាងច្រើន 1,000។",
  ],
  input: true,
  options: [
    ...BASE,
    ...SCHED,
    CMD_FILTER,
    num(
      "toleranceSec",
      120,
      [
        "A start up to this many seconds after the scheduled time counts as that run.",
        "ការចាប់ផ្តើមរហូតដល់ចំនួនវិនាទីនេះក្រោយពេលកាលវិភាគរាប់ជាការដំណើរការនោះ។",
      ],
      1,
      86400,
    ),
  ],
  samples: [
    {
      input:
        "2026-01-15T00:00:01Z h CRON[1]: (root) CMD (job)\n2026-01-15T01:00:01Z h CRON[2]: (root) CMD (job)\n2026-01-15T03:00:02Z h CRON[3]: (root) CMD (job)\n2026-01-15T04:00:01Z h CRON[4]: (root) CMD (job)",
      schedule: "0 * * * *",
    },
    {
      input:
        "2026-01-15T10:00:00Z h CRON[1]: (root) CMD (a)\n2026-01-15T10:20:00Z h CRON[2]: (root) CMD (a)\n2026-01-15T10:30:00Z h CRON[3]: (root) CMD (a)",
      schedule: "*/10 * * * *",
      toleranceSec: 30,
    },
  ],
  related: ["cron-execution-delay-analyzer", "cron-missed-job-recovery-planner", "cron-missed-schedule-calculator"],
  refs: REFS,
  run: (o, text) => {
    const { entries } = readLog(o, text);
    const { cron, zone } = sched(o);
    const f = (o.str("command", "") ?? "").trim().toLowerCase();
    const tol = o.int("toleranceSec", 120, 1, 86400) * 1000;
    const obs = entries
      .filter((e) => isStart(e) && e.t !== null && (!f || runKey(e).toLowerCase().includes(f)))
      .map((e) => e.t as number)
      .sort((a, b) => a - b);
    if (obs.length === 0) invalid("no job start found in the log (check the command filter)");
    // a first start that is a little late still belongs to the slot just before it
    const slot = runsBefore(cron, obs[0] + 1000, 1, zone)[0];
    const from = slot && obs[0] - slot.utc <= tol ? slot.utc - 1000 : obs[0] - 1000;
    const to = obs[obs.length - 1] + 1000;
    const expected: number[] = [];
    let cursor = from;
    while (expected.length < MAX_RUNS) {
      const batch = runsAfter(cron, cursor, Math.min(500, MAX_RUNS - expected.length), zone).filter((r) => r.utc <= to);
      if (batch.length === 0) break;
      expected.push(...batch.map((r) => r.utc));
      cursor = batch[batch.length - 1].utc;
      if (batch.length < 500) break;
    }
    const used = new Set<number>();
    const miss: number[] = [];
    for (const e of expected) {
      const idx = obs.findIndex((t, i) => !used.has(i) && t >= e - 1000 && t <= e + tol);
      if (idx < 0) miss.push(e);
      else used.add(idx);
    }
    const stray = obs.filter((_, i) => !used.has(i));
    return out(
      [
        `# ${bilingual("Missed executions", "ការដំណើរការដែលខកខាន")}`,
        "",
        `${bilingual("Schedule", "កាលវិភាគ")}: ${o.str("schedule", "")} (${zone.id}); ${bilingual("log covers", "កំណត់ហេតុគ្របដណ្តប់")} ${isoZ(obs[0])} .. ${isoZ(obs[obs.length - 1])}`,
        `${bilingual("Expected", "រំពឹង")}: ${expected.length}; ${bilingual("seen", "បានឃើញ")}: ${expected.length - miss.length}; ${bilingual("missing", "បាត់")}: ${miss.length}; ${bilingual("starts that match no slot", "ការចាប់ផ្តើមដែលមិនត្រូវរន្ធណា")}: ${stray.length}`,
        "",
        ...(miss.length
          ? [h2("Missing runs", "ការដំណើរការដែលបាត់"), fence(miss.slice(0, 200).map(isoZ).join("\n"))]
          : [bilingual("No scheduled run is missing in the covered period.", "គ្មានការដំណើរការតាមកាលវិភាគដែលបាត់ក្នុងរយៈពេលដែលគ្របដណ្តប់ទេ។")]),
        ...(stray.length
          ? [
              "",
              h2("Starts that match no scheduled time", "ការចាប់ផ្តើមដែលមិនត្រូវនឹងពេលកាលវិភាគ"),
              fence(stray.slice(0, 50).map(isoZ).join("\n")),
            ]
          : []),
        ...(expected.length >= MAX_RUNS
          ? ["", bilingual("Only the first 1,000 expected runs were compared.", "បានប្រៀបធៀបតែការដំណើរការដែលរំពឹង 1,000 ដំបូងប៉ុណ្ណោះ។")]
          : []),
      ].join("\n"),
      "cron-missed.md",
      { missing: miss.length },
      "text/markdown",
    );
  },
});

const duplicates = tool({
  kh: "ឧបករណ៍រកការដំណើរការ Cron ស្ទួន",
  ov: [
    "Finds the same command started more than once within a short window: two crontab entries, two hosts, a doubled daemon or a DST repeat.",
    "រកពាក្យបញ្ជាដូចគ្នាដែលចាប់ផ្តើមលើសពីមួយដងក្នុងរយៈពេលខ្លី៖ ធាតុ crontab ពីរ ម៉ាស៊ីនពីរ daemon ទ្វេ ឬការធ្វើម្តងទៀតនៃ DST។",
  ],
  use: ["Use it when a job seems to run twice.", "ប្រើពេលការងារហាក់ដូចជាដំណើរការពីរដង។"],
  limit: [
    LOG_LIMIT[0] + " Two starts close together are listed as a possible duplicate; they can also be two legitimate entries.",
    LOG_LIMIT[1] + " ការចាប់ផ្តើមពីរជិតគ្នាត្រូវបានរាយជាស្ទួនដែលអាចមាន៖ ពួកវាក៏អាចជាធាតុត្រឹមត្រូវពីរ។",
  ],
  input: true,
  options: [
    ...BASE,
    CMD_FILTER,
    num(
      "windowSec",
      60,
      ["Starts of the same command this close count as duplicates.", "ការចាប់ផ្តើមនៃពាក្យបញ្ជាដូចគ្នាជិតគ្នាប៉ុណ្ណេះរាប់ជាស្ទួន។"],
      0,
      86400,
    ),
  ],
  samples: [
    { input: SAMPLE_LOG, year: 2026 },
    {
      input:
        "2026-01-15T10:00:00Z h CRON[1]: (root) CMD (x)\n2026-01-15T10:00:00Z h CRON[2]: (alice) CMD (x)\n2026-01-15T11:00:00Z h CRON[3]: (root) CMD (x)",
      windowSec: 5,
    },
  ],
  related: ["cron-duplicate-execution-analyzer", "cron-overlapping-execution-detector", "cron-daylight-saving-time-error-analyzer"],
  refs: REFS,
  run: (o, text) => {
    const { entries } = readLog(o, text);
    const f = (o.str("command", "") ?? "").trim().toLowerCase();
    const w = o.int("windowSec", 60, 0, 86400) * 1000;
    const by = new Map<string, { t: number; user: string; line: number }[]>();
    for (const e of entries.filter(isStart)) {
      if (e.t === null || (f && !runKey(e).toLowerCase().includes(f))) continue;
      by.set(runKey(e), [...(by.get(runKey(e)) ?? []), { t: e.t, user: e.user, line: e.line }]);
    }
    const rows: (string | number)[][] = [];
    for (const [k, v] of by) {
      v.sort((a, b) => a.t - b.t);
      for (let i = 1; i < v.length; i += 1)
        if (v[i].t - v[i - 1].t <= w)
          rows.push([
            k.slice(0, 70),
            isoZ(v[i - 1].t),
            isoZ(v[i].t),
            `${(v[i].t - v[i - 1].t) / 1000} ${isKh() ? "វិនាទី" : "s"}`,
            `${v[i - 1].user || "-"} / ${v[i].user || "-"}`,
            `${v[i - 1].line}, ${v[i].line}`,
          ]);
    }
    return out(
      [
        `# ${bilingual("Possible duplicate runs", "ការដំណើរការស្ទួនដែលអាចមាន")}`,
        "",
        rows.length
          ? table(["command", "first start", "second start", "apart", "users", "lines"], rows)
          : bilingual("No duplicate start within the window.", "គ្មានការចាប់ផ្តើមស្ទួនក្នុងរយៈពេលទេ។"),
        "",
        bilingual(
          "Same user and same second usually means two crontab entries or two daemons; different users means the entry exists in two crontabs.",
          "អ្នកប្រើដូចគ្នា និងវិនាទីដូចគ្នាជាធម្មតាមានន័យថាធាតុ crontab ពីរ ឬ daemon ពីរ៖ អ្នកប្រើផ្សេងគ្នាមានន័យថាធាតុមានក្នុង crontab ពីរ។",
        ),
      ].join("\n"),
      "cron-duplicates.md",
      { duplicates: rows.length },
      "text/markdown",
    );
  },
});

const overlapping = tool({
  kh: "ឧបករណ៍រកការដំណើរការ Cron ជាន់គ្នា",
  ov: [
    "Finds runs of the same job that started before the previous run had finished, using the start and end lines of the log.",
    "រកការដំណើរការនៃការងារដូចគ្នាដែលចាប់ផ្តើមមុនការដំណើរការមុនបានបញ្ចប់ ដោយប្រើបន្ទាត់ចាប់ផ្តើម និងបញ្ចប់នៃកំណត់ហេតុ។",
  ],
  use: ["Use it to decide whether a job needs a lock.", "ប្រើដើម្បីសម្រេចថាការងារត្រូវការសោឬអត់។"],
  limit: [
    LOG_LIMIT[0] +
      " It needs end lines (CMDEND on Debian with -L 15, or a wrapper that logs start and done): without them nothing can be said about overlap.",
    LOG_LIMIT[1] + " វាត្រូវការបន្ទាត់បញ្ចប់ (CMDEND លើ Debian ជាមួយ -L 15 ឬស្គ្រីបរុំដែលកត់ត្រា start និង done)៖ បើគ្មានវា មិនអាចនិយាយអ្វីអំពីការជាន់គ្នាបានទេ។",
  ],
  input: true,
  options: [...BASE, CMD_FILTER],
  samples: [
    {
      input:
        "2026-01-15T10:00:00Z job start\n2026-01-15T10:07:00Z job done, exit code 0\n2026-01-15T10:05:00Z job start\n2026-01-15T10:12:00Z job done, exit code 0",
    },
    { input: "2026-01-15T10:00:00Z a start\n2026-01-15T10:02:00Z a done\n2026-01-15T10:05:00Z a start\n2026-01-15T10:06:00Z a done" },
  ],
  related: ["cron-concurrent-execution-simulator", "cron-flock-command-generator", "cron-duplicate-execution-detector"],
  refs: [...REFS, "flock"],
  run: (o, text) => {
    const { entries } = readLog(o, text);
    const f = (o.str("command", "") ?? "").trim().toLowerCase();
    const runs = pairRuns(entries).filter(
      (p) => p.end && p.seconds !== null && p.start.t !== null && (!f || p.key.toLowerCase().includes(f)),
    );
    if (runs.length === 0) invalid("no start/end pair found: overlap can only be judged from lines that log the end of a run");
    const by = new Map<string, typeof runs>();
    for (const r of runs) by.set(r.key, [...(by.get(r.key) ?? []), r]);
    const rows: (string | number)[][] = [];
    for (const [k, v] of by) {
      v.sort((a, b) => (a.start.t as number) - (b.start.t as number));
      for (let i = 1; i < v.length; i += 1) {
        const prevEnd = v[i - 1].end!.t as number;
        const st = v[i].start.t as number;
        if (st < prevEnd)
          rows.push([
            k.replace("\t", " ").slice(0, 60),
            isoZ(v[i - 1].start.t),
            isoZ(prevEnd),
            isoZ(st),
            `${(prevEnd - st) / 1000} ${isKh() ? "វិនាទី" : "s"}`,
          ]);
      }
    }
    return out(
      [
        `# ${bilingual("Overlapping runs", "ការដំណើរការជាន់គ្នា")}`,
        "",
        `${bilingual("Complete runs checked", "ការដំណើរការពេញលេញដែលបានពិនិត្យ")}: ${runs.length}`,
        "",
        rows.length
          ? table(["job", "first start", "first end", "next start", "overlap"], rows)
          : bilingual("No overlap found.", "រកមិនឃើញការជាន់គ្នាទេ។"),
        ...(rows.length ? ["", bilingual("Add a lock (flock -n) or lengthen the interval.", "បន្ថែមសោ (flock -n) ឬបង្កើនចន្លោះ។")] : []),
      ].join("\n"),
      "cron-overlaps.md",
      { overlaps: rows.length },
      "text/markdown",
    );
  },
});

const THRESH = txt("threshold", "30m", ["Duration limit such as 30m, 1h or 90s.", "ដែនកំណត់រយៈពេលដូចជា 30m, 1h ឬ 90s។"]);
const longRunning = tool({
  kh: "ឧបករណ៍រកការងារ Cron ដែលដំណើរការយូរ",
  ov: [
    "Lists runs whose measured duration is above a limit, with the start, the duration and the exit status.",
    "រាយការដំណើរការដែលរយៈពេលដែលបានវាស់លើសដែនកំណត់ ជាមួយការចាប់ផ្តើម រយៈពេល និង exit status។",
  ],
  use: ["Use it to find jobs that are drifting towards their interval or timeout.", "ប្រើដើម្បីរកការងារដែលកំពុងរសាត់ទៅរកចន្លោះ ឬ timeout របស់វា។"],
  limit: [
    LOG_LIMIT[0] + " It needs start and end lines; runs with no end are not judged here (see the stuck job detector).",
    LOG_LIMIT[1] + " វាត្រូវការបន្ទាត់ចាប់ផ្តើម និងបញ្ចប់៖ ការដំណើរការគ្មានការបញ្ចប់មិនត្រូវបានវិនិច្ឆ័យនៅទីនេះទេ (មើលឧបករណ៍រកការងារជាប់)។",
  ],
  input: true,
  options: [...BASE, CMD_FILTER, THRESH],
  samples: [
    {
      input:
        "2026-01-15T01:00:00Z backup start\n2026-01-15T01:07:30Z backup done, exit code 0\n2026-01-16T01:00:00Z backup start\n2026-01-16T01:52:10Z backup done, exit code 0",
      threshold: "30m",
    },
    {
      input: "2026-01-15T01:00:00Z a start\n2026-01-15T01:00:09Z a done\n2026-01-15T02:00:00Z a start\n2026-01-15T02:00:50Z a done",
      threshold: "20s",
    },
  ],
  related: ["cron-stuck-job-detector", "cron-execution-duration-analyzer", "cron-job-timeout-generator"],
  refs: REFS,
  run: (o, text) => {
    const { entries } = readLog(o, text);
    const lim = parseDuration(o.str("threshold", "30m") ?? "");
    if (lim === null || lim <= 0) invalid("threshold is not a duration");
    const f = (o.str("command", "") ?? "").trim().toLowerCase();
    const runs = pairRuns(entries).filter(
      (p) => p.seconds !== null && p.seconds > (lim as number) && (!f || p.key.toLowerCase().includes(f)),
    );
    return out(
      [
        `# ${bilingual("Long running jobs", "ការងារដែលដំណើរការយូរ")}`,
        "",
        `${bilingual("Limit", "ដែនកំណត់")}: ${fmtSeconds(lim as number)}`,
        "",
        runs.length
          ? table(
              ["job", "start", "duration", "exit"],
              runs.map((p) => [
                p.key.replace("\t", " ").slice(0, 60),
                isoZ(p.start.t),
                fmtSeconds(p.seconds as number),
                p.end?.exit ?? "-",
              ]),
            )
          : bilingual("No run is longer than the limit.", "គ្មានការដំណើរការណាវែងជាងដែនកំណត់ទេ។"),
      ].join("\n"),
      "cron-long-running.md",
      { runs: runs.length },
      "text/markdown",
    );
  },
});

const stuck = tool({
  kh: "ឧបករណ៍រកការងារ Cron ដែលជាប់",
  ov: [
    "Lists jobs that started but never logged an end and are older than a limit at the reference time (default: the last time in the log).",
    "រាយការងារដែលចាប់ផ្តើមប៉ុន្តែមិនដែលកត់ត្រាការបញ្ចប់ ហើយចាស់ជាងដែនកំណត់នៅពេលយោង (លំនាំដើម៖ ពេលចុងក្រោយក្នុងកំណត់ហេតុ)។",
  ],
  use: ["Use it to find hung jobs that hold locks or connections.", "ប្រើដើម្បីរកការងារដែលព្យួរដែលកាន់សោ ឬការតភ្ជាប់។"],
  limit: [
    LOG_LIMIT[0] +
      " A missing end line also happens when the end is simply not logged (plain cron): the tool only reports when the log does contain end lines for other runs, and says so otherwise. It cannot see a running process; check ps on the host.",
    LOG_LIMIT[1] +
      " ការបាត់បន្ទាត់បញ្ចប់ក៏កើតឡើងពេលការបញ្ចប់មិនត្រូវបានកត់ត្រា (cron ធម្មតា)៖ ឧបករណ៍រាយការណ៍តែពេលកំណត់ហេតុមានបន្ទាត់បញ្ចប់សម្រាប់ការដំណើរការផ្សេង ហើយនិយាយបែបនោះបើមិនដូច្នោះ។ វាមើលមិនឃើញដំណើរការដែលកំពុងដំណើរការ៖ ពិនិត្យ ps លើម៉ាស៊ីន។",
  ],
  input: true,
  options: [
    ...BASE,
    CMD_FILTER,
    THRESH,
    txt("asOf", "", [
      "Reference time (ISO 8601, UTC). Empty = the last time in the log.",
      "ពេលយោង (ISO 8601 UTC)។ ទទេ = ពេលចុងក្រោយក្នុងកំណត់ហេតុ។",
    ]),
  ],
  samples: [
    {
      input:
        "2026-01-15T01:00:00Z backup start\n2026-01-15T01:05:00Z backup done, exit code 0\n2026-01-16T01:00:00Z backup start\n2026-01-16T09:00:00Z other start\n2026-01-16T09:00:05Z other done, exit code 0",
      threshold: "1h",
    },
    {
      input: "2026-01-15T01:00:00Z a start\n2026-01-15T01:00:09Z a done\n2026-01-15T02:00:00Z a start",
      threshold: "10m",
      asOf: "2026-01-15T02:30:00Z",
    },
  ],
  related: ["cron-long-running-job-detector", "cron-job-lock-error-analyzer", "cron-job-timeout-analyzer"],
  refs: REFS,
  run: (o, text) => {
    const { entries } = readLog(o, text);
    const lim = parseDuration(o.str("threshold", "30m") ?? "");
    if (lim === null || lim <= 0) invalid("threshold is not a duration");
    const times = entries.map((e) => e.t).filter((t): t is number => t !== null);
    if (times.length === 0) invalid("the log has no readable time");
    const asOfText = (o.str("asOf", "") ?? "").trim();
    const asOf = asOfText ? Date.parse(/[Zz]|[+-]\d{2}:?\d{2}$/.test(asOfText) ? asOfText : `${asOfText}Z`) : Math.max(...times);
    if (!Number.isFinite(asOf)) invalid("asOf must look like 2026-01-15T12:00:00Z");
    const f = (o.str("command", "") ?? "").trim().toLowerCase();
    const runs = pairRuns(entries);
    const anyEnd = runs.some((p) => p.end !== null);
    const open = runs.filter(
      (p) =>
        p.end === null &&
        p.start.t !== null &&
        asOf - (p.start.t as number) > (lim as number) * 1000 &&
        (!f || p.key.toLowerCase().includes(f)),
    );
    return out(
      [
        `# ${bilingual("Jobs without an end", "ការងារដែលគ្មានការបញ្ចប់")}`,
        "",
        `${bilingual("Reference time", "ពេលយោង")}: ${isoZ(asOf)}; ${bilingual("limit", "ដែនកំណត់")}: ${fmtSeconds(lim as number)}`,
        "",
        !anyEnd
          ? bilingual(
              "The log contains no end line at all, so a missing end proves nothing here: log the end of the job (CMDEND or a wrapper) to use this tool.",
              "កំណត់ហេតុមិនមានបន្ទាត់បញ្ចប់ទាល់តែសោះ ដូច្នេះការបាត់ការបញ្ចប់មិនបញ្ជាក់អ្វីនៅទីនេះទេ៖ កត់ត្រាការបញ្ចប់នៃការងារ (CMDEND ឬស្គ្រីបរុំ) ដើម្បីប្រើឧបករណ៍នេះ។",
            )
          : open.length
            ? table(
                ["job", "started", "age"],
                open.map((p) => [
                  p.key.replace("\t", " ").slice(0, 60),
                  isoZ(p.start.t),
                  fmtSeconds((asOf - (p.start.t as number)) / 1000),
                ]),
              )
            : bilingual("No run is older than the limit without an end.", "គ្មានការដំណើរការណាចាស់ជាងដែនកំណត់ដោយគ្មានការបញ្ចប់ទេ។"),
      ].join("\n"),
      "cron-stuck.md",
      { stuck: open.length },
      "text/markdown",
    );
  },
});

export const monitoringMore: Record<string, CronTool> = {
  "cron-execution-delay-analyzer": delay,
  "cron-job-failure-analyzer": failure,
  "cron-job-success-rate-calculator": rateTool("success"),
  "cron-job-failure-rate-calculator": rateTool("failure"),
  "cron-job-runtime-calculator": runtimeCalc,
  "cron-missed-execution-detector": missed,
  "cron-duplicate-execution-detector": duplicates,
  "cron-overlapping-execution-detector": overlapping,
  "cron-long-running-job-detector": longRunning,
  "cron-stuck-job-detector": stuck,
  "cron-job-exit-code-analyzer": exitTool,
};
