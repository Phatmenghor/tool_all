/* Cron monitoring and logging, part 1: log viewer, parser, formatter, analyzer, filter, search, error extractor and history analyzers. */
import type { CronTool } from "../core/spec";
import { fence, h2, invalid, isKh, num, out, pick, selD, tool, txt, bool } from "../core/c-kit";
import { bilingual, fmtSeconds, isoZ, pairRuns, safeMatcher, statsOf, table, type Entry } from "../core/c-log";
import { CMD_FILTER, LOG_INPUT, LOG_LIMIT, SAMPLE_LOG, YEAR_OPT, ZONE_OPT, isStart, readLog, runKey } from "../core/c-logkit";
import { monitoringMore } from "./monitoring-b";
import { monitoringGen } from "./monitoring-c";

const BASE = [LOG_INPUT, YEAR_OPT, ZONE_OPT];
const REFS = ["man-cron-8", "man-crontab-5"];
const KINDS = [
  "start",
  "end",
  "error",
  "mail",
  "reload",
  "edit",
  "info",
  "wrapper-start",
  "wrapper-end",
  "wrapper-fail",
  "anacron-start",
  "anacron-end",
  "other",
] as const;

const KIND_KH: Record<string, string> = {
  start: "ចាប់ផ្តើម",
  end: "បញ្ចប់",
  error: "កំហុស",
  info: "ព័ត៌មាន",
  mail: "សំបុត្រ",
  reload: "ផ្ទុកឡើងវិញ",
  "wrapper-start": "ស្គ្រីបរុំចាប់ផ្តើម",
  "wrapper-end": "ស្គ្រីបរុំបញ្ចប់",
  "wrapper-fail": "ស្គ្រីបរុំបរាជ័យ",
  edit: "កែសម្រួល",
  "anacron-start": "anacron ចាប់ផ្តើម",
  "anacron-end": "anacron បញ្ចប់",
  other: "ផ្សេងទៀត",
};
const kindLabel = (k: string): string => (isKh() ? (KIND_KH[k] ?? k) : k);
const row = (e: Entry): string[] => [
  String(e.line),
  isoZ(e.t),
  e.user || e.host,
  kindLabel(e.kind),
  (e.cmd || e.msg || e.raw).slice(0, 160),
];

const viewer = tool({
  kh: "ឧបករណ៍មើលកំណត់ហេតុ Cron",
  ov: [
    "Shows a pasted cron log as a readable table: time, user, event kind and command, with a count of each kind.",
    "បង្ហាញកំណត់ហេតុ cron ដែលបិទភ្ជាប់ជាតារាងដែលអានបាន៖ ពេលវេលា អ្នកប្រើ ប្រភេទព្រឹត្តិការណ៍ និងពាក្យបញ្ជា ជាមួយការរាប់ប្រភេទនីមួយៗ។",
  ],
  use: ["Use it to read a noisy syslog or journal extract without grep.", "ប្រើដើម្បីអានអត្ថបទ syslog ឬ journal ដែលមានសំលេងរំខានដោយមិនប្រើ grep។"],
  limit: LOG_LIMIT,
  input: true,
  options: [
    ...BASE,
    num("maxRows", 200, ["Rows shown (the counts always use every line).", "ជួរដែលបង្ហាញ (ការរាប់ប្រើគ្រប់បន្ទាត់ជានិច្ច)។"], 1, 5000),
  ],
  samples: [
    { input: SAMPLE_LOG, year: 2026 },
    {
      input:
        "2026-01-15T02:30:01+07:00 db1 CRON[1]: (postgres) CMD (/usr/bin/vacuumdb -a)\n2026-01-15T02:45:09+07:00 db1 CRON[2]: (CRON) error (grandchild #3 failed with exit status 1)",
      maxRows: 10,
    },
  ],
  related: ["cron-log-parser", "cron-log-analyzer", "cron-error-log-extractor"],
  refs: REFS,
  run: (o, text) => {
    const { entries, unparsed } = readLog(o, text);
    const counts = new Map<string, number>();
    for (const e of entries) counts.set(e.kind, (counts.get(e.kind) ?? 0) + 1);
    const max = o.int("maxRows", 200, 1, 5000);
    return out(
      [
        `# ${bilingual("Cron log", "កំណត់ហេតុ Cron")}`,
        "",
        `${bilingual("Lines", "បន្ទាត់")}: ${entries.length}, ${bilingual("not recognised", "មិនស្គាល់")}: ${unparsed}`,
        "",
        table(
          ["kind", "count"],
          [...counts].sort((a, b) => b[1] - a[1]).map(([k, n]) => [kindLabel(k), n]),
        ),
        "",
        h2("Entries", "ធាតុ"),
        table(["line", "time (UTC)", "user", "kind", "command or message"], entries.slice(0, max).map(row), max),
      ].join("\n"),
      "cron-log.md",
      { lines: entries.length },
      "text/markdown",
    );
  },
});

const parser = tool({
  kh: "ឧបករណ៍វិភាគកំណត់ហេតុ Cron",
  ov: [
    "Parses a pasted cron log into structured JSON: one object per line with time, host, process, pid, user, kind, command, exit status and job name.",
    "វិភាគកំណត់ហេតុ cron ដែលបិទភ្ជាប់ទៅជា JSON មានរចនាសម្ព័ន្ធ៖ វត្ថុមួយក្នុងមួយបន្ទាត់ ជាមួយពេលវេលា host ដំណើរការ pid អ្នកប្រើ ប្រភេទ ពាក្យបញ្ជា exit status និងឈ្មោះការងារ។",
  ],
  use: ["Use it to feed a cron log into a script, a spreadsheet or another tool.", "ប្រើដើម្បីបញ្ចូលកំណត់ហេតុ cron ទៅក្នុងស្គ្រីប សៀវភៅបញ្ជី ឬឧបករណ៍ផ្សេង។"],
  limit: LOG_LIMIT,
  input: true,
  options: BASE,
  samples: [
    { input: SAMPLE_LOG, year: 2026 },
    {
      input:
        "Mar 01 10:00:01 nas CROND[88]: (alice) CMD (/home/alice/bin/rsync-photos)\nMar 01 10:00:01 nas anacron[90]: Job `cron.daily' started",
      year: 2026,
      zone: "Asia/Phnom_Penh",
    },
  ],
  related: ["cron-log-formatter", "cron-log-viewer", "cron-log-analyzer"],
  refs: REFS,
  run: (o, text) => {
    const { entries } = readLog(o, text);
    const json = entries.map((e) => ({
      line: e.line,
      time: e.t === null ? null : isoZ(e.t),
      host: e.host,
      process: e.proc,
      pid: e.pid,
      user: e.user,
      kind: e.kind,
      command: e.cmd,
      exit: e.exit,
      job: e.job,
      message: e.msg,
    }));
    return out(JSON.stringify(json, null, 2), "cron-log.json", { entries: json.length }, "application/json");
  },
});

const formatter = tool({
  kh: "ឧបករណ៍កែទម្រង់កំណត់ហេតុ Cron",
  ov: [
    "Rewrites a cron log into one clean format (ISO 8601 UTC time first) as TSV, CSV or one-line text, so logs from different hosts can be merged and sorted.",
    "សរសេរកំណត់ហេតុ cron ឡើងវិញក្នុងទម្រង់ស្អាតមួយ (ពេលវេលា ISO 8601 UTC មុន) ជា TSV, CSV ឬអត្ថបទមួយបន្ទាត់ ដើម្បីឲ្យកំណត់ហេតុពីម៉ាស៊ីនផ្សេងគ្នាអាចបញ្ចូលគ្នា និងតម្រៀបបាន។",
  ],
  use: ["Use it before sorting or diffing logs from several servers.", "ប្រើមុនតម្រៀប ឬប្រៀបធៀបកំណត់ហេតុពីម៉ាស៊ីនបម្រើច្រើន។"],
  limit: LOG_LIMIT,
  input: true,
  options: [
    ...BASE,
    selD("format", ["tsv", "csv", "text"], "tsv", ["Output format.", "ទម្រង់លទ្ធផល។"]),
    bool("sort", true, ["Sort by time (lines without a time stay at the end).", "តម្រៀបតាមពេលវេលា (បន្ទាត់គ្មានពេលវេលានៅចុង)។"]),
  ],
  samples: [
    { input: SAMPLE_LOG, year: 2026 },
    { input: SAMPLE_LOG, year: 2026, format: "csv", sort: false },
  ],
  related: ["cron-log-parser", "cron-log-filter", "cron-log-viewer"],
  refs: REFS,
  run: (o, text) => {
    const { entries } = readLog(o, text);
    const list = o.bool("sort", true) ? [...entries].sort((a, b) => (a.t ?? Infinity) - (b.t ?? Infinity) || a.line - b.line) : entries;
    const fmt = o.choice("format", ["tsv", "csv", "text"] as const, "tsv");
    const csv = (s: string) => {
      const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
      return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
    };
    const rows = list.map((e) => [
      isoZ(e.t),
      e.host,
      e.user,
      e.kind,
      e.exit === null ? "" : String(e.exit),
      (e.cmd || e.msg || e.raw).replace(/[\t\r\n]+/g, " "),
    ]);
    const body =
      fmt === "tsv"
        ? ["time\thost\tuser\tkind\texit\tcommand", ...rows.map((r) => r.join("\t"))].join("\n")
        : fmt === "csv"
          ? ["time,host,user,kind,exit,command", ...rows.map((r) => r.map(csv).join(","))].join("\n")
          : rows.map((r) => `${r[0]} ${r[1]} ${r[2] ? `(${r[2]}) ` : ""}${r[3]}${r[4] ? ` exit=${r[4]}` : ""} ${r[5]}`).join("\n");
    return out(body, `cron-log.${fmt === "text" ? "txt" : fmt}`, { rows: rows.length }, fmt === "csv" ? "text/csv" : "text/plain");
  },
});

const analyzer = tool({
  kh: "ឧបករណ៍វិភាគកំណត់ហេតុ Cron",
  ov: [
    "Summarises a cron log: time span, runs per command and per user, runs per hour of day, errors and mail lines, and how many lines could not be read.",
    "សង្ខេបកំណត់ហេតុ cron៖ រយៈពេល ការដំណើរការក្នុងមួយពាក្យបញ្ជា និងមួយអ្នកប្រើ ការដំណើរការក្នុងមួយម៉ោងនៃថ្ងៃ កំហុស និងបន្ទាត់សំបុត្រ និងចំនួនបន្ទាត់ដែលមិនអាចអាន។",
  ],
  use: ["Use it for a first look at what cron did on a host.", "ប្រើសម្រាប់ការមើលដំបូងថា cron បានធ្វើអ្វីលើម៉ាស៊ីន។"],
  limit: LOG_LIMIT,
  input: true,
  options: BASE,
  samples: [
    { input: SAMPLE_LOG, year: 2026 },
    {
      input:
        "2026-01-15T00:00:01Z h CRON[1]: (root) CMD (a)\n2026-01-15T12:00:01Z h CRON[2]: (root) CMD (a)\n2026-01-15T12:30:01Z h CRON[3]: (bob) CMD (b)",
    },
  ],
  related: ["cron-log-viewer", "cron-execution-history-analyzer", "cron-monitoring-report-generator"],
  refs: REFS,
  run: (o, text) => {
    const { entries, unparsed } = readLog(o, text);
    const starts = entries.filter(isStart);
    const byCmd = new Map<string, number>();
    const byUser = new Map<string, number>();
    const hours = new Array<number>(24).fill(0);
    for (const e of starts) {
      byCmd.set(runKey(e), (byCmd.get(runKey(e)) ?? 0) + 1);
      if (e.user) byUser.set(e.user, (byUser.get(e.user) ?? 0) + 1);
      if (e.t !== null) hours[new Date(e.t).getUTCHours()] += 1;
    }
    const times = entries.map((e) => e.t).filter((t): t is number => t !== null);
    const errors = entries.filter((e) => e.kind === "error");
    const maxH = Math.max(1, ...hours);
    return out(
      [
        `# ${bilingual("Cron log analysis", "ការវិភាគកំណត់ហេតុ Cron")}`,
        "",
        `- ${bilingual("Lines read", "បន្ទាត់ដែលបានអាន")}: ${entries.length} (${bilingual("not recognised", "មិនស្គាល់")}: ${unparsed})`,
        `- ${bilingual("Job starts", "ការចាប់ផ្តើមការងារ")}: ${starts.length}`,
        `- ${bilingual("Errors", "កំហុស")}: ${errors.length}; ${bilingual("mail lines", "បន្ទាត់សំបុត្រ")}: ${entries.filter((e) => e.kind === "mail").length}`,
        `- ${bilingual("First and last time (UTC)", "ពេលដំបូង និងចុងក្រោយ (UTC)")}: ${isoZ(times.length ? Math.min(...times) : null)} .. ${isoZ(times.length ? Math.max(...times) : null)}`,
        "",
        h2("Runs per command", "ការដំណើរការក្នុងមួយពាក្យបញ្ជា"),
        table(
          ["runs", "command or job"],
          [...byCmd].sort((a, b) => b[1] - a[1]).map(([k, v]) => [v, k.slice(0, 120)]),
          100,
        ),
        "",
        h2("Runs per user", "ការដំណើរការក្នុងមួយអ្នកប្រើ"),
        table(
          ["runs", "user"],
          [...byUser].sort((a, b) => b[1] - a[1]).map(([k, v]) => [v, k]),
        ),
        "",
        h2("Runs per hour of day (UTC)", "ការដំណើរការក្នុងមួយម៉ោងនៃថ្ងៃ (UTC)"),
        fence(hours.map((n, h) => `${String(h).padStart(2, "0")}h ${"#".repeat(Math.round((n / maxH) * 30))} ${n}`).join("\n")),
        "",
        ...(errors.length
          ? [
              h2("Errors", "កំហុស"),
              table(
                ["line", "message"],
                errors.slice(0, 50).map((e) => [e.line, e.msg || e.raw]),
              ),
            ]
          : []),
      ].join("\n"),
      "cron-log-analysis.md",
      { starts: starts.length },
      "text/markdown",
    );
  },
});

const filter = tool({
  kh: "ឧបករណ៍ចម្រោះកំណត់ហេតុ Cron",
  ov: [
    "Keeps only the log lines that match a user, a kind, a command text and a time range, and returns them unchanged.",
    "រក្សាតែបន្ទាត់កំណត់ហេតុដែលត្រូវនឹងអ្នកប្រើ ប្រភេទ អត្ថបទពាក្យបញ្ជា និងចន្លោះពេល ហើយត្រឡប់វាដោយមិនផ្លាស់ប្តូរ។",
  ],
  use: ["Use it to cut a huge log down to one job or one night.", "ប្រើដើម្បីកាត់កំណត់ហេតុដ៏ធំទៅជាការងារមួយ ឬយប់មួយ។"],
  limit: LOG_LIMIT,
  input: true,
  options: [
    ...BASE,
    txt("user", "", ["User name to keep (optional).", "ឈ្មោះអ្នកប្រើដែលត្រូវរក្សា (ស្រេចចិត្ត)។"]),
    selD("kind", ["any", ...KINDS], "any", ["Event kind to keep.", "ប្រភេទព្រឹត្តិការណ៍ដែលត្រូវរក្សា។"]),
    CMD_FILTER,
    txt("from", "", [
      "Start time (ISO 8601, UTC, optional), for example 2026-01-15T03:00:00Z.",
      "ពេលចាប់ផ្តើម (ISO 8601 UTC ស្រេចចិត្ត) ឧទាហរណ៍ 2026-01-15T03:00:00Z។",
    ]),
    txt("to", "", ["End time (ISO 8601, UTC, optional).", "ពេលបញ្ចប់ (ISO 8601 UTC ស្រេចចិត្ត)។"]),
  ],
  samples: [
    { input: SAMPLE_LOG, year: 2026, user: "root", kind: "start" },
    { input: SAMPLE_LOG, year: 2026, command: "backup", from: "2026-01-15T04:00:00Z" },
  ],
  related: ["cron-log-search-tool", "cron-log-viewer", "cron-error-log-extractor"],
  refs: REFS,
  run: (o, text) => {
    const { entries } = readLog(o, text);
    const user = (o.str("user", "") ?? "").trim();
    const kind = o.str("kind", "any") ?? "any";
    const cmd = (o.str("command", "") ?? "").trim().toLowerCase();
    const t = (s: string, n: string) => {
      const v = s.trim();
      if (!v) return null;
      const ms = Date.parse(/[Zz]|[+-]\d{2}:?\d{2}$/.test(v) ? v : `${v}Z`);
      return Number.isFinite(ms) ? ms : invalid(`${n} must look like 2026-01-15T03:00:00Z`);
    };
    const from = t(o.str("from", "") ?? "", "from");
    const to = t(o.str("to", "") ?? "", "to");
    const kept = entries.filter(
      (e) =>
        (!user || e.user === user) &&
        (kind === "any" || e.kind === kind) &&
        (!cmd || `${e.cmd} ${e.job}`.toLowerCase().includes(cmd)) &&
        (from === null || (e.t !== null && e.t >= from)) &&
        (to === null || (e.t !== null && e.t <= to)),
    );
    return out(
      kept.length ? kept.map((e) => e.raw).join("\n") : pick(["(no line matches)", "(គ្មានបន្ទាត់ត្រូវគ្នា)"]),
      "cron-log-filtered.txt",
      { kept: kept.length, of: entries.length },
    );
  },
});

const search = tool({
  kh: "ឧបករណ៍ស្វែងរកកំណត់ហេតុ Cron",
  ov: [
    "Searches a pasted log for a word or a simple pattern and shows each hit with lines of context before and after.",
    "ស្វែងរកពាក្យ ឬលំនាំសាមញ្ញក្នុងកំណត់ហេតុដែលបិទភ្ជាប់ ហើយបង្ហាញលទ្ធផលនីមួយៗជាមួយបន្ទាត់បរិបទមុន និងក្រោយ។",
  ],
  use: [
    "Use it to find every mention of a script, a user or an error and see what happened around it.",
    "ប្រើដើម្បីរកគ្រប់ការលើកឡើងនៃស្គ្រីប អ្នកប្រើ ឬកំហុស ហើយមើលថាអ្វីកើតឡើងជុំវិញវា។",
  ],
  limit: [
    LOG_LIMIT[0] + " Patterns are limited to 200 characters and risky ones (nested repetition, back-references, look-around) are refused.",
    LOG_LIMIT[1] + " លំនាំត្រូវបានកំណត់ត្រឹម 200 តួអក្សរ ហើយលំនាំប្រថុយប្រថាន (ការធ្វើម្តងទៀតជាន់គ្នា back-reference look-around) ត្រូវបានបដិសេធ។",
  ],
  input: true,
  options: [
    LOG_INPUT,
    txt("query", "backup", ["Text to look for.", "អត្ថបទដែលត្រូវរក។"]),
    bool("regex", false, ["Treat the text as a regular expression.", "ចាត់ទុកអត្ថបទជា regular expression។"]),
    bool("ignoreCase", true, ["Ignore upper and lower case.", "មិនប្រកាន់អក្សរធំតូច។"]),
    num("context", 1, ["Lines of context before and after.", "បន្ទាត់បរិបទមុន និងក្រោយ។"], 0, 20),
    num("maxHits", 50, ["Stop after this many hits.", "ឈប់ក្រោយលទ្ធផលចំនួននេះ។"], 1, 1000),
  ],
  samples: [
    { input: SAMPLE_LOG, query: "backup", context: 1 },
    { input: SAMPLE_LOG, query: "exit status [0-9]+", regex: true, context: 0, maxHits: 5 },
  ],
  related: ["cron-log-filter", "cron-error-log-extractor", "cron-log-viewer"],
  refs: REFS,
  run: (o, text) => {
    const q = o.str("query", null, true) as string;
    const match = safeMatcher(q, o.bool("regex", false), o.bool("ignoreCase", true));
    const ctx = o.int("context", 1, 0, 20);
    const max = o.int("maxHits", 50, 1, 1000);
    const ls = text.split(/\r\n|\r|\n/);
    if (ls.length > 100_000) invalid("more than 100,000 lines");
    const parts: string[] = [];
    let hits = 0;
    for (let i = 0; i < ls.length && hits < max; i += 1) {
      if (!match(ls[i])) continue;
      hits += 1;
      parts.push(`--- ${bilingual("hit", "លទ្ធផល")} ${hits} (${bilingual("line", "បន្ទាត់")} ${i + 1})`);
      for (let j = Math.max(0, i - ctx); j <= Math.min(ls.length - 1, i + ctx); j += 1)
        parts.push(`${j === i ? ">" : " "} ${ls[j].slice(0, 500)}`);
    }
    return out(hits ? parts.join("\n") : pick(["(no hit)", "(គ្មានលទ្ធផល)"]), "cron-log-search.txt", { hits });
  },
});

const ERROR_RULES: { id: string; re: RegExp; en: string; kh: string }[] = [
  {
    id: "exit",
    re: /failed with exit status|exit status [1-9]|exit code [1-9]|\bFAILED\b/i,
    en: "Job exited with a failure status",
    kh: "ការងារចេញដោយស្ថានភាពបរាជ័យ",
  },
  { id: "notfound", re: /not found|no such file|command not found/i, en: "Command or file not found", kh: "រកពាក្យបញ្ជា ឬឯកសារមិនឃើញ" },
  {
    id: "denied",
    re: /permission denied|not allowed|operation not permitted|insecure|wrong file mode|bad file mode/i,
    en: "Permission or file mode problem",
    kh: "បញ្ហាសិទ្ធិ ឬ file mode",
  },
  {
    id: "syntax",
    re: /bad (minute|hour|day|month|command|user)|errors? in crontab|premature EOF|missing newline/i,
    en: "Crontab syntax problem",
    kh: "បញ្ហាវាក្យសម្ព័ន្ធ crontab",
  },
  { id: "mail", re: /MAIL|No MTA installed|mailed .* bytes/i, en: "Mail delivery of job output", kh: "ការបញ្ជូនលទ្ធផលការងារតាមសំបុត្រ" },
  {
    id: "access",
    re: /ERROR \(|getpwnam|pam_|account|not in cron\.allow|cron\.deny/i,
    en: "User or account problem",
    kh: "បញ្ហាអ្នកប្រើ ឬគណនី",
  },
  {
    id: "generic",
    re: /\b(error|failed|failure|fatal|cannot|can't|unable|killed|segfault)\b/i,
    en: "Other error text",
    kh: "អត្ថបទកំហុសផ្សេងទៀត",
  },
];
export const classifyError = (text: string): string | null => ERROR_RULES.find((r) => r.re.test(text))?.id ?? null;

const errorExtract = tool({
  kh: "ឧបករណ៍ទាញយកកំហុសពីកំណត់ហេតុ Cron",
  ov: [
    "Pulls the error lines out of a cron log and groups them by cause: failed exit status, not found, permission, crontab syntax, mail and account problems.",
    "ទាញបន្ទាត់កំហុសចេញពីកំណត់ហេតុ cron ហើយដាក់ជាក្រុមតាមមូលហេតុ៖ exit status បរាជ័យ រកមិនឃើញ សិទ្ធិ វាក្យសម្ព័ន្ធ crontab សំបុត្រ និងបញ្ហាគណនី។",
  ],
  use: ["Use it to see only what went wrong in a long log.", "ប្រើដើម្បីមើលតែអ្វីដែលខុសក្នុងកំណត់ហេតុវែង។"],
  limit: LOG_LIMIT,
  input: true,
  options: BASE,
  samples: [
    { input: SAMPLE_LOG, year: 2026 },
    {
      input:
        "Feb 02 01:00:01 h CRON[9]: (alice) ERROR (getpwnam() failed)\nFeb 02 01:00:01 h CRON[10]: (root) WRONG FILE MODE (/etc/cron.d/x)\nFeb 02 01:05:00 h CRON[11]: (root) CMD (/opt/ok.sh)",
      year: 2026,
    },
  ],
  related: ["cron-job-failure-analyzer", "cron-log-search-tool", "cron-error-analyzer"],
  refs: REFS,
  run: (o, text) => {
    const { entries } = readLog(o, text);
    const groups = new Map<string, Entry[]>();
    for (const e of entries) {
      if (
        e.kind === "start" ||
        e.kind === "end" ||
        e.kind === "wrapper-start" ||
        e.kind === "wrapper-end" ||
        e.kind === "reload" ||
        e.kind === "edit"
      )
        continue;
      const id = classifyError(`${e.msg} ${e.raw}`);
      if (!id || (id === "mail" && e.kind !== "mail" && !/No MTA/.test(e.raw))) continue;
      groups.set(id, [...(groups.get(id) ?? []), e]);
    }
    const parts = [`# ${bilingual("Errors in the cron log", "កំហុសក្នុងកំណត់ហេតុ cron")}`, ""];
    for (const r of ERROR_RULES) {
      const g = groups.get(r.id);
      if (!g) continue;
      parts.push(
        `## ${isKh() ? r.kh : r.en} (${g.length})`,
        "",
        fence(
          g
            .slice(0, 50)
            .map((e) => e.raw)
            .join("\n"),
        ),
        "",
      );
    }
    if (groups.size === 0) parts.push(bilingual("No error line found.", "រកមិនឃើញបន្ទាត់កំហុសទេ។"));
    return out(parts.join("\n"), "cron-errors.md", { groups: groups.size }, "text/markdown");
  },
});

const history = tool({
  kh: "ឧបករណ៍វិភាគប្រវត្តិការដំណើរការ Cron",
  ov: [
    "Builds a history per command: how often it ran, the first and last run, the average, shortest and longest gap between runs and how regular the gaps are.",
    "បង្កើតប្រវត្តិក្នុងមួយពាក្យបញ្ជា៖ ដំណើរការញឹកញាប់ប៉ុនណា ការដំណើរការដំបូង និងចុងក្រោយ គម្លាតជាមធ្យម ខ្លីបំផុត និងវែងបំផុតរវាងការដំណើរការ និងភាពទៀងទាត់នៃគម្លាត។",
  ],
  use: ["Use it to check that a job really runs on the schedule you think it does.", "ប្រើដើម្បីពិនិត្យថាការងារដំណើរការតាមកាលវិភាគដែលអ្នកគិតពិតមែន។"],
  limit: LOG_LIMIT,
  input: true,
  options: [...BASE, CMD_FILTER],
  samples: [
    { input: SAMPLE_LOG, year: 2026 },
    {
      input:
        "2026-01-15T00:00:00Z h CRON[1]: (root) CMD (job)\n2026-01-15T01:00:00Z h CRON[2]: (root) CMD (job)\n2026-01-15T02:00:00Z h CRON[3]: (root) CMD (job)\n2026-01-15T05:00:00Z h CRON[4]: (root) CMD (job)",
    },
  ],
  related: ["cron-execution-duration-analyzer", "cron-missed-execution-detector", "cron-log-analyzer"],
  refs: REFS,
  run: (o, text) => {
    const { entries } = readLog(o, text);
    const f = (o.str("command", "") ?? "").trim().toLowerCase();
    const runs = new Map<string, number[]>();
    for (const e of entries.filter(isStart)) {
      if (e.t === null || (f && !runKey(e).toLowerCase().includes(f))) continue;
      runs.set(runKey(e), [...(runs.get(runKey(e)) ?? []), e.t]);
    }
    const rows = [...runs].map(([k, ts]) => {
      const s = [...ts].sort((a, b) => a - b);
      const gaps = s.slice(1).map((t, i) => (t - s[i]) / 1000);
      const st = statsOf(gaps);
      const cv = gaps.length > 1 && st.mean > 0 ? Math.sqrt(gaps.reduce((a, g) => a + (g - st.mean) ** 2, 0) / gaps.length) / st.mean : 0;
      return [
        k.slice(0, 80),
        s.length,
        isoZ(s[0]),
        isoZ(s[s.length - 1]),
        gaps.length ? fmtSeconds(st.mean) : "-",
        gaps.length ? fmtSeconds(st.min) : "-",
        gaps.length ? fmtSeconds(st.max) : "-",
        gaps.length > 1 ? (cv < 0.05 ? bilingual("regular", "ទៀងទាត់") : bilingual("irregular", "មិនទៀងទាត់")) : "-",
      ];
    });
    return out(
      [
        `# ${bilingual("Execution history", "ប្រវត្តិការដំណើរការ")}`,
        "",
        table(["command", "runs", "first", "last", "mean gap", "min gap", "max gap", "pattern"], rows),
        "",
        bilingual("Gaps are measured between start lines, to the second.", "គម្លាតត្រូវបានវាស់រវាងបន្ទាត់ចាប់ផ្តើម ដល់វិនាទី។"),
      ].join("\n"),
      "cron-history.md",
      { commands: rows.length },
      "text/markdown",
    );
  },
});

const duration = tool({
  kh: "ឧបករណ៍វិភាគរយៈពេលដំណើរការ Cron",
  ov: [
    "Pairs start and end lines (CMD/CMDEND by pid, or start/done lines of a wrapper script) and reports the duration per job: count, shortest, average, median, 95th percentile and longest.",
    "ផ្គូផ្គងបន្ទាត់ចាប់ផ្តើម និងបញ្ចប់ (CMD/CMDEND តាម pid ឬបន្ទាត់ start/done របស់ស្គ្រីបរុំ) ហើយរាយការណ៍រយៈពេលក្នុងមួយការងារ៖ ចំនួន ខ្លីបំផុត មធ្យម មធ្យមភាគ ភាគរយទី 95 និងវែងបំផុត។",
  ],
  use: [
    "Use it to pick a sensible timeout and to see jobs that are getting slower.",
    "ប្រើដើម្បីជ្រើសរើស timeout សមរម្យ និងមើលការងារដែលកំពុងយឺតជាងមុន។",
  ],
  limit: [
    LOG_LIMIT[0] +
      " Plain cron does not log the end of a job; without CMDEND or wrapper lines there is nothing to measure. Times have one-second resolution.",
    LOG_LIMIT[1] + " cron ធម្មតាមិនកត់ត្រាការបញ្ចប់នៃការងារទេ៖ បើគ្មាន CMDEND ឬបន្ទាត់ស្គ្រីបរុំ គ្មានអ្វីត្រូវវាស់ទេ។ ពេលវេលាមានភាពល្អិតមួយវិនាទី។",
  ],
  input: true,
  options: [...BASE, CMD_FILTER],
  samples: [
    { input: SAMPLE_LOG, year: 2026 },
    {
      input:
        "2026-01-15T01:00:00Z backup start\n2026-01-15T01:07:30Z backup done, exit code 0\n2026-01-16T01:00:00Z backup start\n2026-01-16T01:12:10Z backup done, exit code 0\n2026-01-17T01:00:00Z backup start\n2026-01-17T01:03:00Z backup FAILED at line 12 (exit 2)",
    },
  ],
  related: ["cron-job-runtime-calculator", "cron-long-running-job-detector", "cron-job-timeout-generator"],
  refs: REFS,
  run: (o, text) => {
    const { entries } = readLog(o, text);
    const f = (o.str("command", "") ?? "").trim().toLowerCase();
    const by = new Map<string, number[]>();
    let open = 0;
    for (const p of pairRuns(entries)) {
      if (f && !p.key.toLowerCase().includes(f)) continue;
      if (p.seconds === null) {
        open += 1;
        continue;
      }
      by.set(p.key.replace("\t", " "), [...(by.get(p.key.replace("\t", " ")) ?? []), p.seconds]);
    }
    const rows = [...by].map(([k, v]) => {
      const s = statsOf(v);
      return [k.slice(0, 80), s.n, fmtSeconds(s.min), fmtSeconds(s.mean), fmtSeconds(s.p50), fmtSeconds(s.p95), fmtSeconds(s.max)];
    });
    return out(
      [
        `# ${bilingual("Execution duration", "រយៈពេលដំណើរការ")}`,
        "",
        rows.length
          ? table(["job", "runs", "min", "mean", "median", "p95", "max"], rows)
          : bilingual("No complete start/end pair found.", "រកមិនឃើញគូចាប់ផ្តើម/បញ្ចប់ពេញលេញទេ។"),
        "",
        `${bilingual("Starts without an end", "ការចាប់ផ្តើមដែលគ្មានការបញ្ចប់")}: ${open}`,
      ].join("\n"),
      "cron-duration.md",
      { jobs: rows.length },
      "text/markdown",
    );
  },
});

export const monitoringTools: Record<string, CronTool> = {
  "cron-log-viewer": viewer,
  "cron-log-parser": parser,
  "cron-log-formatter": formatter,
  "cron-log-analyzer": analyzer,
  "cron-log-filter": filter,
  "cron-log-search-tool": search,
  "cron-error-log-extractor": errorExtract,
  "cron-execution-history-analyzer": history,
  "cron-execution-duration-analyzer": duration,
  ...monitoringMore,
  ...monitoringGen,
};
