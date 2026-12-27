/* Cron Tools, Crontab Management Tools, part 1: generate, edit, parse, format, validate, lint, analyze, compare, merge. Part 2 is in crontab-more.ts. */
import { cronEscape, line, lim, mk, out, schedLine, se, tx, bo, O, textOf, type CronTool, type Opts } from "../core/b-kit";
import { formatCrontab, jobKey, jobText, lintCrontab, parseCrontab, type CrontabFile, type Entry } from "../core/b-crontab";
import { MACRO_FIELDS, hoursOf, vixieSchedule } from "../core/b-sched";
import { crontabMore } from "./crontab-more";
import { BAD_CRONTAB, L, OTHER, REF, SAMPLE_CRONTAB, file, jobsOf, sysOpt } from "../core/b-ct-shared";

const fmtOpts = (o: Opts) => ({
  align: o.bool("align", true),
  sortJobs: o.bool("sortJobs", false),
  varsFirst: o.bool("varsFirst", false),
  collapseBlank: o.bool("collapseBlank", true),
});

const entryJson = (e: Entry) => ({
  line: e.line,
  kind: e.kind,
  ...(e.name !== undefined ? { name: e.name, value: e.value } : {}),
  ...(e.schedule !== undefined ? { schedule: e.schedule, ...(e.user !== undefined ? { user: e.user } : {}), command: e.command } : {}),
  ...(e.problems && e.problems.length > 0 ? { problems: e.problems } : {}),
});

function generate(o: Opts): string {
  const sc = vixieSchedule(schedLine(o));
  const user = line(o, "user", "");
  let cmd = line(o, "command", "/usr/local/bin/backup.sh", true);
  const log = line(o, "logFile", "");
  const lock = o.bool("flock", false);
  if (lock) cmd = `/usr/bin/flock -n /var/lock/${(line(o, "name", "job") || "job").replace(/[^A-Za-z0-9._-]/g, "-")}.lock ${cmd}`;
  if (log) cmd = `${cmd} >> ${log} 2>&1`;
  const comment = line(o, "comment", "");
  const mailto = line(o, "mailto", "");
  const shell = line(o, "shell", "");
  const path = line(o, "path", "");
  const head = [
    ...(shell ? [`SHELL=${shell}`] : []),
    ...(path ? [`PATH=${path}`] : []),
    ...(mailto || o.bool("emptyMailto", false) ? [`MAILTO=${mailto}`] : []),
  ];
  const body = [...(comment ? [`# ${comment}`] : []), [sc.text, ...(user ? [user] : []), cronEscape(cmd)].join(" ")];
  return `${[...head, ...body].join("\n")}\n`;
}

export const crontabGenerator = mk({
  kh: "កម្មវិធីបង្កើត Crontab",
  subj: ["a crontab entry with optional variables and a comment", "ធាតុ crontab ដែលមានអថេរ និងមតិយោបល់ស្រេចចិត្ត"],
  lim: L,
  opts: [
    O.schedule,
    O.command,
    tx(
      "user",
      "",
      "User column for a system crontab (/etc/crontab, /etc/cron.d). Leave empty for a normal user crontab.",
      "ជួរអ្នកប្រើសម្រាប់ crontab ប្រព័ន្ធ។ ទុកទទេសម្រាប់ crontab អ្នកប្រើធម្មតា។",
    ),
    tx("comment", "", "Comment line written above the job.", "បន្ទាត់មតិយោបល់ដែលសរសេរពីលើការងារ។"),
    tx("mailto", "", "MAILTO address (empty = no MAILTO line).", "អាសយដ្ឋាន MAILTO (ទទេ = គ្មានបន្ទាត់ MAILTO)។"),
    tx("shell", "", "SHELL variable, for example /bin/bash (empty = not written).", "អថេរ SHELL ឧទាហរណ៍ /bin/bash (ទទេ = មិនសរសេរ)។"),
    tx("path", "", "PATH variable (empty = not written).", "អថេរ PATH (ទទេ = មិនសរសេរ)។"),
    tx(
      "logFile",
      "",
      "Append stdout and stderr to this log file (empty = no redirect).",
      "បន្ថែម stdout និង stderr ទៅឯកសារកំណត់ហេតុនេះ (ទទេ = គ្មានការបញ្ជូនបន្ត)។",
    ),
    bo("flock", false, "Wrap the command in flock -n so two runs can never overlap.", "ដាក់ពាក្យបញ្ជាក្នុង flock -n ដើម្បីកុំឲ្យការរត់ពីរត្រួតគ្នា។"),
    bo("emptyMailto", false, "Write MAILTO= (empty) to turn mail off.", "សរសេរ MAILTO= (ទទេ) ដើម្បីបិទអ៊ីមែល។"),
    tx("name", "job", "Name used for the lock file when flock is on.", "ឈ្មោះសម្រាប់ឯកសារ lock ពេលបើក flock។"),
  ],
  s: [
    { schedule: "0 2 * * *", command: "/usr/local/bin/backup.sh", comment: "nightly backup", logFile: "/var/log/backup.log" },
    {
      schedule: "*/10 * * * 1-5",
      command: "/usr/bin/date +%F",
      user: "deploy",
      mailto: "",
      emptyMailto: true,
      flock: true,
      name: "date-job",
      shell: "/bin/bash",
      path: "/usr/local/bin:/usr/bin:/bin",
    },
  ],
  rel: ["crontab-validator", "crontab-linter", "crontab-comment-generator"],
  refs: REF,
  run: (o) => out(generate(o), "crontab.txt"),
});

const editor = mk({
  kh: "កម្មវិធីកែសម្រួល Crontab",
  subj: ["an edited copy of a pasted crontab", "ច្បាប់ចម្លងដែលបានកែនៃ crontab ដែលបានបិទភ្ជាប់"],
  input: true,
  lim: L,
  opts: [
    se(
      "action",
      ["disable", "enable", "remove", "append", "set-variable", "replace-schedule"],
      "disable",
      "What to do: comment a job out, uncomment it, remove it, append a line, set a variable or replace a schedule.",
      "អ្វីដែលត្រូវធ្វើ៖ ដាក់មតិយោបល់ការងារ ដកមតិយោបល់ លុប បន្ថែមបន្ទាត់ កំណត់អថេរ ឬជំនួសកាលវិភាគ។",
    ),
    tx(
      "match",
      "backup",
      "Text that selects the job (a substring of its command). Used by disable, enable, remove and replace-schedule.",
      "អត្ថបទដែលជ្រើសការងារ (ផ្នែកនៃពាក្យបញ្ជា)។",
    ),
    tx(
      "value",
      "",
      "New line, variable assignment (NAME=value) or new schedule, depending on the action.",
      "បន្ទាត់ថ្មី ការកំណត់អថេរ (NAME=value) ឬកាលវិភាគថ្មី អាស្រ័យលើសកម្មភាព។",
    ),
    sysOpt,
  ],
  s: [
    { input: SAMPLE_CRONTAB, action: "disable", match: "backup" },
    { input: SAMPLE_CRONTAB, action: "set-variable", value: "MAILTO=admin@example.com" },
  ],
  rel: ["crontab-job-enable-disable-generator", "crontab-formatter", "crontab-validator"],
  refs: REF,
  run: (o, text) => {
    const f = file(o, text);
    const action = o.choice("action", ["disable", "enable", "remove", "append", "set-variable", "replace-schedule"], "disable");
    const match = line(o, "match", "");
    const value = line(o, "value", "");
    const hit = (e: Entry) => (e.kind === "job" || e.kind === "disabled") && match !== "" && (e.command ?? "").includes(match);
    const outLines: string[] = [];
    let changed = 0;
    for (const e of f.entries) {
      if (action === "disable" && e.kind === "job" && hit(e)) {
        outLines.push(`#${e.raw}`);
        changed++;
      } else if (action === "enable" && e.kind === "disabled" && hit(e)) {
        outLines.push(e.raw.replace(/^\s*#+\s?/, ""));
        changed++;
      } else if (action === "remove" && hit(e)) changed++;
      else if (action === "replace-schedule" && e.kind === "job" && hit(e)) {
        const sc = vixieSchedule(value);
        outLines.push(jobText({ ...e, fields: sc.fields, macro: sc.macro }));
        changed++;
      } else if (action === "set-variable" && e.kind === "var" && value.startsWith(`${e.name}=`)) {
        outLines.push(value);
        changed++;
      } else outLines.push(e.raw);
    }
    if (action === "append" && value) {
      outLines.push(value);
      changed++;
    }
    if (action === "set-variable") {
      if (!/^[A-Za-z_][A-Za-z0-9_]*=/.test(value))
        return out("Enter the variable as NAME=value in the value option.\n", "crontab.txt", { changed: 0 });
      if (changed === 0) {
        outLines.unshift(value);
        changed = 1;
      }
    }
    return out(`${outLines.join("\n")}\n`, "crontab.txt", { changedLines: changed });
  },
});

const parser = mk({
  kh: "កម្មវិធីញែក Crontab",
  subj: [
    "a structured report of a crontab (variables, jobs, disabled jobs, problems)",
    "របាយការណ៍រចនាសម្ព័ន្ធនៃ crontab (អថេរ ការងារ ការងារបិទ បញ្ហា)",
  ],
  input: true,
  lim: L,
  opts: [sysOpt],
  s: [
    { input: SAMPLE_CRONTAB },
    { input: "0 5 * * * root /usr/bin/updatedb\n#30 4 * * 0 root /usr/bin/fstrim -a\nSHELL=/bin/sh\n", system: true },
  ],
  rel: ["crontab-validator", "crontab-job-extractor", "crontab-formatter"],
  refs: REF,
  run: (o, text) => {
    const f = file(o, text);
    const c = (k: string) => f.entries.filter((e) => e.kind === k).length;
    return {
      format: f.system ? "system crontab (user column)" : "user crontab",
      lines: f.entries.length,
      jobs: c("job"),
      disabledJobs: c("disabled"),
      variables: c("var"),
      comments: c("comment"),
      invalid: c("invalid"),
      endsWithNewline: f.endsWithNewline,
      entries: f.entries.filter((e) => e.kind !== "blank").map(entryJson),
    };
  },
});

const formatter = mk({
  kh: "កម្មវិធីតម្រឹម Crontab",
  subj: ["a tidy crontab with aligned columns and a final newline", "crontab ដែលរៀបចំស្អាតជាមួយជួរតម្រឹម និងបន្ទាត់ថ្មីចុងក្រោយ"],
  input: true,
  lim: L,
  opts: [
    bo("align", true, "Align the five schedule columns.", "តម្រឹមជួរកាលវិភាគទាំងប្រាំ។"),
    bo("sortJobs", false, "Sort the jobs by text (comments stay in place).", "តម្រៀបការងារតាមអត្ថបទ (មតិយោបល់នៅដដែល)។"),
    bo("varsFirst", false, "Move variable assignments above the jobs.", "ផ្លាស់ប្តូរការកំណត់អថេរទៅពីលើការងារ។"),
    bo("collapseBlank", true, "Collapse runs of blank lines into one.", "បង្រួមបន្ទាត់ទទេជាប់គ្នាទៅមួយ។"),
    sysOpt,
  ],
  s: [
    {
      input:
        "0   2 *  * *    /usr/local/bin/backup.sh\n\n\n*/15 * * * *   /usr/bin/curl -fsS https://example.com/ping\nMAILTO = ops@example.com",
    },
    { input: SAMPLE_CRONTAB, sortJobs: true, varsFirst: true },
  ],
  rel: ["crontab-linter", "crontab-parser", "crontab-validator"],
  refs: REF,
  run: (o, text) => out(formatCrontab(file(o, text), fmtOpts(o)), "crontab.txt"),
});

const validator = mk({
  kh: "កម្មវិធីផ្ទៀងផ្ទាត់ Crontab",
  subj: ["a pass/fail check of every line of a crontab", "ការត្រួតពិនិត្យជាប់/ធ្លាក់នៃរាល់បន្ទាត់របស់ crontab"],
  input: true,
  lim: L,
  opts: [sysOpt],
  s: [{ input: SAMPLE_CRONTAB }, { input: BAD_CRONTAB }],
  rel: ["crontab-linter", "crontab-parser", "crontab-analyzer"],
  refs: REF,
  run: (o, text) => {
    const f = file(o, text);
    const errors = lintCrontab(f, f.system).filter((x) => x.severity === "error");
    return { valid: errors.length === 0, errorCount: errors.length, errors };
  },
});

const linter = mk({
  kh: "កម្មវិធីត្រួតពិនិត្យ Crontab (Linter)",
  subj: ["a lint report with errors, warnings and hints for a crontab", "របាយការណ៍ lint ដែលមានកំហុស ការព្រមាន និងគន្លឹះសម្រាប់ crontab"],
  input: true,
  lim: L,
  opts: [sysOpt],
  s: [{ input: SAMPLE_CRONTAB }, { input: BAD_CRONTAB }],
  rel: ["crontab-validator", "crontab-formatter", "crontab-analyzer"],
  refs: REF,
  run: (o, text) => {
    const f = file(o, text);
    const findings = lintCrontab(f, f.system);
    const n = (s: string) => findings.filter((x) => x.severity === s).length;
    return { errors: n("error"), warnings: n("warning"), hints: n("info"), findings };
  },
});

const analyzer = mk({
  kh: "កម្មវិធីវិភាគ Crontab",
  subj: [
    "statistics of a crontab: jobs per frequency class, busiest hours, variables and risks",
    "ស្ថិតិនៃ crontab៖ ការងារតាមថ្នាក់ប្រេកង់ ម៉ោងមមាញឹក អថេរ និងហានិភ័យ",
  ],
  input: true,
  lim: lim(
    "Runs per day is counted from the minute and hour fields only; the day-of-month, month and day-of-week fields are not combined, so it is the count on a day that matches.",
    "ចំនួនដងក្នុងមួយថ្ងៃរាប់ពីវាលនាទី និងម៉ោងប៉ុណ្ណោះ វាលថ្ងៃ ខែ និងថ្ងៃក្នុងសប្តាហ៍មិនបញ្ចូលគ្នាទេ ដូច្នេះវាជាចំនួនក្នុងថ្ងៃដែលត្រូវនឹង។",
  ),
  opts: [sysOpt],
  s: [{ input: SAMPLE_CRONTAB }, { input: "* * * * * /bin/a\n0 */6 * * * /bin/b\n30 2 * * 1-5 /bin/c\n@daily /bin/d\n", system: false }],
  rel: ["crontab-linter", "crontab-parser", "crontab-file-configuration-analyzer"],
  refs: REF,
  run: (o, text) => {
    const f = file(o, text);
    const js = jobsOf(f);
    const hourLoad = new Array<number>(24).fill(0);
    const perJob = js.map((e) => {
      const five = e.macro ? (MACRO_FIELDS[e.macro]?.split(" ") ?? null) : (e.fields ?? null);
      const h = five ? hoursOf(five) : null;
      const runs = h ? h.minutes.length * h.hours.length : null;
      if (h) for (const hr of h.hours) hourLoad[hr] += h.minutes.length;
      return { line: e.line, schedule: e.schedule, runsPerMatchingDay: runs, command: (e.command ?? "").slice(0, 80) };
    });
    const total = perJob.reduce((a, b) => a + (b.runsPerMatchingDay ?? 0), 0);
    let busiest = 0;
    hourLoad.forEach((v, i) => {
      if (v > hourLoad[busiest]) busiest = i;
    });
    const findings = lintCrontab(f, f.system);
    return {
      jobs: js.length,
      reboot: js.filter((e) => e.macro === "@reboot").length,
      everyMinute: js.filter((e) => e.schedule === "* * * * *").length,
      totalRunsPerMatchingDay: total,
      busiestHour: total > 0 ? `${String(busiest).padStart(2, "0")}:00 (${hourLoad[busiest]} runs)` : "none",
      runsByHour: Object.fromEntries(hourLoad.map((v, i) => [String(i).padStart(2, "0"), v]).filter(([, v]) => (v as number) > 0)),
      variables: f.entries.filter((e) => e.kind === "var").map((e) => e.name),
      risks: findings.filter((x) => x.severity !== "info").map((x) => `line ${x.line}: ${x.rule}`),
      jobsDetail: perJob,
    };
  },
});

function sig(f: CrontabFile): Map<string, Entry> {
  const m = new Map<string, Entry>();
  for (const e of f.entries) {
    if (e.kind === "job") m.set(`job:${jobKey(e)}`, e);
    else if (e.kind === "var") m.set(`var:${e.name}`, e);
  }
  return m;
}

const comparison = mk({
  kh: "កម្មវិធីប្រៀបធៀប Crontab",
  subj: ["the difference between two crontabs", "ភាពខុសគ្នារវាង crontab ពីរ"],
  input: true,
  lim: L,
  opts: [OTHER, sysOpt],
  s: [
    {
      input: SAMPLE_CRONTAB,
      other:
        "MAILTO=admin@example.com\nPATH=/usr/local/bin:/usr/bin:/bin\n0 2 * * * /usr/local/bin/backup.sh >> /var/log/backup.log 2>&1\n0 4 * * * /usr/local/bin/clean.sh\n",
    },
    { input: "0 1 * * * /bin/a\n", other: "0 1 * * * /bin/a\n0 2 * * * /bin/b\n" },
  ],
  rel: ["crontab-merger", "crontab-duplicate-remover", "crontab-parser"],
  refs: REF,
  run: (o, text) => {
    const a = file(o, text);
    const b = parseCrontab(textOf(o.str("other", "", true) ?? "", "second crontab"), o.bool("system", false));
    const sa = sig(a);
    const sb = sig(b);
    const onlyA = [...sa].filter(([k]) => !sb.has(k));
    const onlyB = [...sb].filter(([k]) => !sa.has(k));
    const changedVars = [...sa].filter(([k, e]) => k.startsWith("var:") && sb.has(k) && sb.get(k)?.value !== e.value);
    const lineOf = ([, e]: [string, Entry]) => e.raw;
    return {
      identical: onlyA.length === 0 && onlyB.length === 0 && changedVars.length === 0,
      removed: onlyA.filter(([k]) => !changedVars.some(([c]) => c === k)).map(lineOf),
      added: onlyB.filter(([k]) => !changedVars.some(([c]) => c === k)).map(lineOf),
      changedVariables: changedVars.map(([k, e]) => ({ name: k.slice(4), from: e.value, to: sb.get(k)?.value })),
      commonJobs: [...sa].filter(([k]) => k.startsWith("job:") && sb.has(k)).length,
    };
  },
});

const merger = mk({
  kh: "កម្មវិធីបញ្ចូល Crontab",
  subj: ["one crontab merged from two, without duplicate jobs", "crontab មួយដែលបញ្ចូលពីពីរ ដោយគ្មានការងារស្ទួន"],
  input: true,
  lim: L,
  opts: [
    OTHER,
    se(
      "conflict",
      ["second-wins", "first-wins"],
      "second-wins",
      "When both crontabs set the same variable, which value is kept.",
      "ពេល crontab ទាំងពីរកំណត់អថេរដូចគ្នា តម្លៃមួយណាត្រូវរក្សា។",
    ),
    sysOpt,
  ],
  s: [
    { input: "MAILTO=a@example.com\n0 2 * * * /bin/a\n", other: "MAILTO=b@example.com\n0 2 * * * /bin/a\n0 3 * * * /bin/b\n" },
    { input: SAMPLE_CRONTAB, other: "# extra\n*/5 * * * * /usr/bin/true\n", conflict: "first-wins" },
  ],
  rel: ["crontab-comparison", "crontab-duplicate-remover", "crontab-formatter"],
  refs: REF,
  run: (o, text) => {
    const a = file(o, text);
    const b = parseCrontab(textOf(o.str("other", "", true) ?? "", "second crontab"), o.bool("system", false));
    const second = o.choice("conflict", ["second-wins", "first-wins"], "second-wins") === "second-wins";
    const varMap = new Map<string, string>();
    for (const e of [...a.entries, ...b.entries])
      if (e.kind === "var" && e.name !== undefined && (second || !varMap.has(e.name))) varMap.set(e.name, e.raw.trim());
    const seen = new Set<string>();
    const body: string[] = [];
    for (const e of [...a.entries, ...b.entries]) {
      if (e.kind === "job") {
        const k = jobKey(e);
        if (seen.has(k)) continue;
        seen.add(k);
        body.push(e.raw);
      } else if (e.kind === "comment" || e.kind === "disabled") {
        if (!body.includes(e.raw)) body.push(e.raw);
      }
    }
    return out(`${[...varMap.values(), ...body].join("\n")}\n`, "crontab.txt", { jobs: seen.size, variables: varMap.size });
  },
});

export const crontabTools: Record<string, CronTool> = {
  "crontab-generator": crontabGenerator,
  "crontab-editor": editor,
  "crontab-parser": parser,
  "crontab-formatter": formatter,
  "crontab-validator": validator,
  "crontab-linter": linter,
  "crontab-analyzer": analyzer,
  "crontab-comparison": comparison,
  "crontab-merger": merger,
  ...crontabMore,
};
