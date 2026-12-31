/* Git Statistics & Reporting part 1 (agent A): log viewing, filtering, counting and activity analysis of pasted git output. Nothing here runs Git. */
import { allLines, bo, fail, inp, json, line, mk, nu, out, se, table, tx, withRelated, type GitTool } from "../core/git-common";
import { isoDay, parseShortlog, type LogCommit } from "../core/git-log";
import { SAMPLE_LOG, SAMPLE_SHORTLOG } from "../core/a-samples";
import {
  WEEKDAYS,
  authorKey,
  bar,
  csvLine,
  dayKey,
  duration,
  fixed,
  getLog,
  groupCount,
  heatChar,
  mean,
  median,
  monthKey,
  needDates,
  sortedDesc,
  sum,
  weekKey,
  LOG_REFS,
  logTool,
} from "../core/a-kit";
import { statisticsMoreTools } from "./statistics-more";
const R = LOG_REFS;

const viewer = logTool({
  kh: "ឧបករណ៍មើល Git Log",
  ov: [
    "Shows pasted git log output as a readable list: date, short hash, author, files changed, lines and subject, with the option to show the files of each commit.",
    "បង្ហាញលទ្ធផល git log ដែលបានបិទភ្ជាប់ជាបញ្ជីដែលអាចអានបាន៖ កាលបរិច្ឆេទ hash ខ្លី អ្នកនិពន្ធ ឯកសារដែលបានផ្លាស់ប្តូរ បន្ទាត់ និងប្រធានបទ ជាមួយជម្រើសបង្ហាញឯកសារនៃ commit នីមួយៗ។",
  ],
  extra: [
    bo("files", false, "List the files of each commit.", "រាយឯកសារនៃ commit នីមួយៗ។"),
    nu("limit", 100, 1, 5000, "Maximum commits shown.", "ចំនួន commit អតិបរមាដែលបង្ហាញ។"),
  ],
  s: [
    { input: SAMPLE_LOG, limit: 4 },
    { input: SAMPLE_LOG, files: true, limit: 2 },
  ],
  run: (o, cs) =>
    out(
      cs
        .slice(0, o.int("limit", 100, 1, 5000))
        .map(
          (c) =>
            `${c.date ? isoDay(c.date) : c.dateRaw} ${c.hash.slice(0, 7)} ${c.author} [${c.fileCount} files +${c.added}/-${c.deleted}]${c.merge ? " (merge)" : ""}\n    ${c.subject}${o.bool("files") ? c.files.map((f) => `\n      ${f.added}\t${f.deleted}\t${f.path}`).join("") : ""}`,
        )
        .join("\n"),
      "git-log-view.txt",
    ),
});

const parser = logTool({
  kh: "ឧបករណ៍វិភាគ Git Log",
  ov: [
    "Parses git log output (tab separated, default or oneline) into structured commits and reports which format was detected, how many commits were read and how many lines were skipped.",
    "វិភាគលទ្ធផល git log (ដាច់ដោយ tab លំនាំដើម ឬ oneline) ទៅជា commit មានរចនាសម្ព័ន្ធ ហើយរាយការណ៍ទ្រង់ទ្រាយដែលរកឃើញ ចំនួន commit ដែលបានអាន និងចំនួនបន្ទាត់ដែលរំលង។",
  ],
  extra: [se("format", ["text", "json"], "text", "Output format.", "ទ្រង់ទ្រាយលទ្ធផល។")],
  run: (o, cs, text) => {
    const r = getLog(text);
    if (o.str("format", "text") === "json")
      return out(json({ format: r.format, skipped: r.skipped, commits: r.commits }), "git-log-parsed.json", {}, "application/json");
    return out(
      [
        `Format detected: ${r.format}`,
        `Commits read: ${cs.length}   lines skipped: ${r.skipped}`,
        `Dates: ${cs.filter((c) => c.date).length}   numstat: ${cs.filter((c) => c.files.length).length}   merges: ${cs.filter((c) => c.merge).length}`,
        "",
        ...cs.slice(0, 20).map((c) => `${c.hash.slice(0, 7)} | ${c.author} | ${c.date ? isoDay(c.date) : "-"} | ${c.subject}`),
      ].join("\n"),
      "git-log-parsed.txt",
    );
  },
});

const formatter = logTool({
  kh: "ឧបករណ៍ធ្វើទ្រង់ទ្រាយ Git Log",
  ov: [
    "Re-formats git log output with a template ({hash} {short} {author} {email} {date} {subject} {files} {added} {deleted}) or one of the presets: oneline, markdown list, tab separated.",
    "ធ្វើទ្រង់ទ្រាយលទ្ធផល git log ឡើងវិញដោយ template ({hash} {short} {author} {email} {date} {subject} {files} {added} {deleted}) ឬមួយក្នុងចំណោមការកំណត់ជាមុន៖ oneline បញ្ជី markdown ដាច់ដោយ tab។",
  ],
  extra: [
    se("preset", ["oneline", "markdown", "tsv", "template"], "oneline", "Preset to use.", "ការកំណត់ជាមុនដែលត្រូវប្រើ។"),
    tx("template", "{short} {subject} ({author}, {date})", "Template for the template preset.", "template សម្រាប់ការកំណត់ជាមុន template។"),
  ],
  s: [
    { input: SAMPLE_LOG, preset: "markdown" },
    { input: SAMPLE_LOG, preset: "template", template: "{date}: {subject} - {author}" },
  ],
  run: (o, cs) => {
    const p = o.str("preset", "oneline") ?? "oneline";
    const tpl = line(o, "template", "{short} {subject}");
    const f = (c: LogCommit): string =>
      ({
        oneline: `${c.hash.slice(0, 7)} ${c.subject}`,
        markdown: `- ${c.subject} (\`${c.hash.slice(0, 7)}\`, ${c.author})`,
        tsv: [c.hash, c.author, c.date ? isoDay(c.date) : "", c.subject].join("\t"),
        template: tpl.replace(
          /\{(hash|short|author|email|date|subject|files|added|deleted)\}/g,
          (_m, k: string) =>
            ({
              hash: c.hash,
              short: c.hash.slice(0, 7),
              author: c.author,
              email: c.email,
              date: c.date ? isoDay(c.date) : c.dateRaw,
              subject: c.subject,
              files: String(c.fileCount),
              added: String(c.added),
              deleted: String(c.deleted),
            })[k] ?? "",
        ),
      })[p] ?? "";
    return out(cs.map(f).join("\n"), p === "markdown" ? "git-log.md" : "git-log.txt");
  },
});

const filter = logTool({
  kh: "ឧបករណ៍ត្រង Git Log",
  ov: [
    "Filters pasted git log output by author, text, date range, path, minimum size and merges, and prints the matching commits in the same format as a re-usable list.",
    "ត្រងលទ្ធផល git log ដែលបានបិទភ្ជាប់តាមអ្នកនិពន្ធ អត្ថបទ ជួរកាលបរិច្ឆេទ ផ្លូវ ទំហំអប្បបរមា និង merge ហើយបោះពុម្ព commit ដែលត្រូវគ្នាជាបញ្ជីដែលអាចប្រើឡើងវិញ។",
  ],
  extra: [
    tx("author", "", "Author name or email contains.", "ឈ្មោះ ឬអ៊ីមែលអ្នកនិពន្ធមាន។"),
    tx("text", "", "Subject contains.", "ប្រធានបទមាន។"),
    tx("since", "", "From date YYYY-MM-DD (inclusive).", "ពីកាលបរិច្ឆេទ YYYY-MM-DD (រួមបញ្ចូល)។"),
    tx("until", "", "Until date YYYY-MM-DD (inclusive).", "ដល់កាលបរិច្ឆេទ YYYY-MM-DD (រួមបញ្ចូល)។"),
    tx("path", "", "Commit touches a path starting with this.", "commit ប៉ះផ្លូវដែលចាប់ផ្តើមដោយនេះ។"),
    bo("noMerges", true, "Leave out merge commits.", "ទុក merge commit ចោល។"),
  ],
  s: [
    { input: SAMPLE_LOG, author: "ada" },
    { input: SAMPLE_LOG, since: "2026-01-01", path: "src/ui" },
  ],
  run: (o, cs) => {
    const day = (k: string): string => {
      const v = line(o, k);
      if (v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) fail("aBadValue", { name: k });
      return v;
    };
    const a = line(o, "author").toLowerCase();
    const q = line(o, "text").toLowerCase();
    const p = line(o, "path");
    const since = day("since");
    const until = day("until");
    const r = cs.filter(
      (c) =>
        (!a || authorKey(c).toLowerCase().includes(a)) &&
        (!q || c.subject.toLowerCase().includes(q)) &&
        (!p || c.files.some((f) => f.path.startsWith(p))) &&
        (!o.bool("noMerges", true) || !c.merge) &&
        (!since || (c.date && isoDay(c.date) >= since)) &&
        (!until || (c.date && isoDay(c.date) <= until)),
    );
    return out(
      [
        `${r.length} of ${cs.length} commits match`,
        "",
        ...r.map((c) => `${c.hash.slice(0, 7)} ${c.date ? isoDay(c.date) : ""} ${c.author}: ${c.subject}`),
      ].join("\n"),
      "git-log-filtered.txt",
    );
  },
});

const search = logTool({
  kh: "ឧបករណ៍ស្វែងរកក្នុង Git Log",
  ov: [
    "Searches pasted git log output for words in subjects, bodies, authors and file paths. All words must match (AND); matching is case-insensitive and plain text, so no pattern can hang the browser.",
    "ស្វែងរកក្នុងលទ្ធផល git log ដែលបានបិទភ្ជាប់សម្រាប់ពាក្យក្នុងប្រធានបទ តួសារ អ្នកនិពន្ធ និងផ្លូវឯកសារ។ ត្រូវតែផ្គូផ្គងពាក្យទាំងអស់ (AND) ការផ្គូផ្គងមិនប្រកាន់អក្សរតូចធំ និងជាអត្ថបទធម្មតា ដូច្នេះគ្មានលំនាំណាអាចធ្វើឲ្យកម្មវិធីរុករកគាំងទេ។",
  ],
  extra: [
    tx("query", "fix crash", "Words to find, separated by spaces.", "ពាក្យដែលត្រូវរក បំបែកដោយចន្លោះ។"),
    se(
      "where",
      ["subject", "everywhere"],
      "everywhere",
      "Search only subjects or also bodies, authors and paths.",
      "ស្វែងរកតែប្រធានបទ ឬតួសារ អ្នកនិពន្ធ និងផ្លូវផងដែរ។",
    ),
  ],
  s: [
    { input: SAMPLE_LOG, query: "fix" },
    { input: SAMPLE_LOG, query: "src config", where: "everywhere" },
  ],
  run: (o, cs) => {
    const words = line(o, "query", "", true).toLowerCase().split(/\s+/).filter(Boolean).slice(0, 20);
    const hay = (c: LogCommit) =>
      (o.str("where", "everywhere") === "subject"
        ? c.subject
        : [c.subject, c.body, c.author, c.email, ...c.files.map((f) => f.path)].join("\n")
      ).toLowerCase();
    const r = cs.filter((c) => words.every((w) => hay(c).includes(w)));
    return out(
      [
        `${r.length} of ${cs.length} commits contain: ${words.join(" + ")}`,
        "",
        ...r.slice(0, 200).map((c) => `${c.hash.slice(0, 7)} ${c.date ? isoDay(c.date) : ""} ${c.author}: ${c.subject}`),
      ].join("\n"),
      "git-log-search.txt",
    );
  },
});

const statistics = logTool({
  kh: "ឧបករណ៍វិភាគស្ថិតិ Git Log",
  ov: [
    "Summarises a log: totals, commits per weekday and per hour, top authors and months, and the average commit size.",
    "សង្ខេប log៖ សរុប commit ក្នុងមួយថ្ងៃក្នុងសប្តាហ៍ និងម៉ោង អ្នកនិពន្ធកំពូល និងខែ និងទំហំ commit ជាមធ្យម។",
  ],
  s: [{ input: SAMPLE_LOG }, { input: SAMPLE_LOG.split("\n\n").slice(0, 4).join("\n\n") }],
  run: (_o, cs) => {
    const d = needDates(cs);
    const wd = groupCount(d, (c) => WEEKDAYS[c.date.wday]);
    const mx = Math.max(...wd.values());
    return out(
      [
        `Commits ${cs.length}, authors ${new Set(cs.map(authorKey)).size}, +${sum(cs.map((c) => c.added))} -${sum(cs.map((c) => c.deleted))}, average ${fixed(mean(cs.map((c) => c.added + c.deleted)))} lines per commit`,
        "",
        "Per weekday:",
        ...[1, 2, 3, 4, 5, 6, 0].map(
          (i) => `  ${WEEKDAYS[i]} ${String(wd.get(WEEKDAYS[i]) ?? 0).padStart(3)} ${bar(wd.get(WEEKDAYS[i]) ?? 0, mx, 24)}`,
        ),
        "",
        "Top authors:",
        ...sortedDesc(groupCount(cs, authorKey))
          .slice(0, 5)
          .map(([k, v]) => `  ${String(v).padStart(3)} ${k}`),
        "",
        "Top months:",
        ...sortedDesc(groupCount(d, (c) => monthKey(c.date)))
          .slice(0, 5)
          .map(([k, v]) => `  ${k} ${v}`),
      ].join("\n"),
      "git-log-statistics.txt",
    );
  },
});

const shortlog = mk({
  kind: "parse",
  kh: "ឧបករណ៍វិភាគ Git Shortlog",
  sensitive: true,
  ov: [
    "Analyses git shortlog output (-sn, -sne or the grouped form): commits per author with share, cumulative share and the bus factor, the number of people who wrote half of the commits.",
    "វិភាគលទ្ធផល git shortlog (-sn, -sne ឬទម្រង់ដាក់ជាក្រុម)៖ commit ក្នុងមួយអ្នកនិពន្ធជាមួយចំណែក ចំណែកបូកយោង និង bus factor ចំនួនមនុស្សដែលសរសេរពាក់កណ្តាលនៃ commit។",
  ],
  limPlus: ["Input command: git shortlog -sne HEAD", "ពាក្យបញ្ជាសម្រាប់ធាតុចូល៖ git shortlog -sne HEAD"],
  opts: [inp("Output of git shortlog -sne.", "លទ្ធផលនៃ git shortlog -sne។")],
  s: [{ input: SAMPLE_SHORTLOG }, { input: "Ada (2):\n      first\n      second\n\nGrace (1):\n      third" }],
  refs: R,
  run: (_o, text) => {
    const e = parseShortlog(allLines(text)).sort((a, b) => b.count - a.count);
    if (!e.length) fail("aNothing", { expected: "git shortlog output" });
    const total = sum(e.map((x) => x.count));
    let acc = 0;
    let bus = 0;
    const rows = e.map((x) => {
      acc += x.count;
      if (acc - x.count < total / 2) bus += 1;
      return [x.author, x.email || "-", x.count, `${((x.count / total) * 100).toFixed(1)}%`, `${((acc / total) * 100).toFixed(1)}%`];
    });
    return out(
      `${table(["author", "email", "commits", "share", "cumulative"], rows)}\n\nTotal ${total} commits, ${e.length} authors. Bus factor (people for 50%): ${bus}.`,
      "git-shortlog.txt",
    );
  },
});

const contributors = logTool({
  kh: "ឧបករណ៍បង្កើតស្ថិតិអ្នករួមចំណែក Git",
  ov: [
    "Generates a contributor table (commits, lines added and deleted, first and last commit) as text, Markdown or CSV, ready to paste into a README or report.",
    "បង្កើតតារាងអ្នករួមចំណែក (commit បន្ទាត់ដែលបានបន្ថែម និងលុប commit ដំបូង និងចុងក្រោយ) ជាអក្សរ Markdown ឬ CSV រួចរាល់សម្រាប់បិទភ្ជាប់ទៅ README ឬរបាយការណ៍។",
  ],
  extra: [
    se("format", ["text", "markdown", "csv"], "text", "Output format.", "ទ្រង់ទ្រាយលទ្ធផល។"),
    bo("byEmail", true, "Group by email (otherwise by name).", "ដាក់ជាក្រុមតាមអ៊ីមែល (បើមិនដូច្នោះតាមឈ្មោះ)។"),
  ],
  s: [
    { input: SAMPLE_LOG, format: "markdown" },
    { input: SAMPLE_LOG, format: "csv" },
  ],
  run: (o, cs) => {
    const key = (c: LogCommit) => (o.bool("byEmail", true) ? authorKey(c) : c.author);
    const by = new Map<string, LogCommit[]>();
    for (const c of cs) by.set(key(c), [...(by.get(key(c)) ?? []), c]);
    const rows = [...by]
      .sort((a, b) => b[1].length - a[1].length)
      .map(([k, l]) => {
        const ds = l.filter((c) => c.date).map((c) => c.date!);
        ds.sort((a, b) => a.ms - b.ms);
        return [
          k,
          l.length,
          sum(l.map((c) => c.added)),
          sum(l.map((c) => c.deleted)),
          ds.length ? isoDay(ds[0]) : "-",
          ds.length ? isoDay(ds[ds.length - 1]) : "-",
        ];
      });
    const head = ["contributor", "commits", "added", "deleted", "first", "last"];
    const f = o.str("format", "text");
    if (f === "csv") return out([csvLine(head), ...rows.map(csvLine)].join("\n"), "contributors.csv", {}, "text/csv");
    if (f === "markdown")
      return out(
        [
          `| ${head.join(" | ")} |`,
          `| ${head.map(() => "---").join(" | ")} |`,
          ...rows.map((r) => `| ${r.map((x) => String(x).replace(/\|/g, "\\|")).join(" | ")} |`),
        ].join("\n"),
        "contributors.md",
        {},
        "text/markdown",
      );
    return out(table(head, rows), "contributors.txt");
  },
});

const author = logTool({
  kh: "ឧបករណ៍វិភាគស្ថិតិអ្នកនិពន្ធ Git",
  ov: [
    "Profiles one author from the log: commits, share, lines, days active, favourite hours and weekdays, most changed files and typical commit size.",
    "បង្ហាញប្រវត្តិរូបអ្នកនិពន្ធម្នាក់ពី log៖ commit ចំណែក បន្ទាត់ ថ្ងៃសកម្ម ម៉ោង និងថ្ងៃក្នុងសប្តាហ៍ដែលចូលចិត្ត ឯកសារដែលកែច្រើនបំផុត និងទំហំ commit ធម្មតា។",
  ],
  extra: [tx("author", "Ada", "Part of the author name or email.", "ផ្នែកនៃឈ្មោះ ឬអ៊ីមែលអ្នកនិពន្ធ។")],
  s: [
    { input: SAMPLE_LOG, author: "Ada" },
    { input: SAMPLE_LOG, author: "grace" },
  ],
  run: (o, cs) => {
    const a = line(o, "author", "", true).toLowerCase();
    const mine = cs.filter((c) => authorKey(c).toLowerCase().includes(a));
    if (!mine.length) fail("aNothing", { expected: `commits by "${a}"` });
    const d = mine.filter((c) => c.date) as (LogCommit & { date: NonNullable<LogCommit["date"]> })[];
    const files = sortedDesc(
      groupCount(
        mine.flatMap((c) => c.files),
        (f) => f.path,
      ),
    ).slice(0, 5);
    const hours = sortedDesc(groupCount(d, (c) => `${String(c.date.h).padStart(2, "0")}:00`))[0];
    const wdays = sortedDesc(groupCount(d, (c) => WEEKDAYS[c.date.wday]))[0];
    return out(
      [
        `Author: ${[...new Set(mine.map(authorKey))].join(", ")}`,
        `Commits: ${mine.length} of ${cs.length} (${((mine.length / cs.length) * 100).toFixed(1)}%)`,
        `Lines: +${sum(mine.map((c) => c.added))} -${sum(mine.map((c) => c.deleted))}, median commit ${fixed(median(mine.map((c) => c.added + c.deleted)))} lines`,
        `Days active: ${new Set(d.map((c) => dayKey(c.date))).size}`,
        hours ? `Favourite hour: ${hours[0]} (${hours[1]} commits), weekday: ${wdays[0]}` : "",
        "Most changed files:",
        ...(files.length ? files.map(([k, v]) => `  ${v}  ${k}`) : ["  (no numstat in this format)"]),
      ]
        .filter(Boolean)
        .join("\n"),
      "git-author.txt",
    );
  },
});

const count = logTool({
  kh: "ឧបករណ៍គណនាចំនួន Git Commit",
  ov: [
    "Counts commits in a pasted log in total or grouped by author, day, week, month, weekday or hour, optionally leaving merges out.",
    "រាប់ commit ក្នុង log ដែលបានបិទភ្ជាប់សរុប ឬដាក់ជាក្រុមតាមអ្នកនិពន្ធ ថ្ងៃ សប្តាហ៍ ខែ ថ្ងៃក្នុងសប្តាហ៍ ឬម៉ោង ជាជម្រើសទុក merge ចោល។",
  ],
  extra: [
    se("by", ["total", "author", "day", "week", "month", "weekday", "hour"], "author", "Group by.", "ដាក់ជាក្រុមតាម។"),
    bo("noMerges", false, "Leave out merges.", "ទុក merge ចោល។"),
  ],
  s: [
    { input: SAMPLE_LOG, by: "author" },
    { input: SAMPLE_LOG, by: "month" },
  ],
  run: (o, all) => {
    const cs = o.bool("noMerges") ? all.filter((c) => !c.merge) : all;
    const by = o.str("by", "author") ?? "author";
    if (by === "total") return out(`${cs.length} commits`, "git-count.txt");
    const d = by === "author" ? cs : needDates(cs);
    const m = groupCount(d as (LogCommit & { date: NonNullable<LogCommit["date"]> })[], (c) =>
      by === "author"
        ? authorKey(c)
        : by === "day"
          ? dayKey(c.date)
          : by === "week"
            ? weekKey(c.date)
            : by === "month"
              ? monthKey(c.date)
              : by === "weekday"
                ? WEEKDAYS[c.date.wday]
                : String(c.date.h).padStart(2, "0"),
    );
    const rows = by === "author" ? sortedDesc(m) : [...m].sort((a, b) => a[0].localeCompare(b[0]));
    return out(
      [
        `${cs.length} commits`,
        "",
        ...rows.map(([k, v]) => `${k.padEnd(34)} ${String(v).padStart(4)} ${bar(v, Math.max(...m.values()), 20)}`),
      ].join("\n"),
      "git-count.txt",
    );
  },
});

const frequency = logTool({
  kh: "ឧបករណ៍គណនាភាពញឹកញាប់នៃ Git Commit",
  ov: [
    "Calculates how often commits happen: per day and per week averages, active days, the longest streak of consecutive days and the longest gap with no commit.",
    "គណនាថាតើ commit កើតឡើងញឹកញាប់ប៉ុណ្ណា៖ មធ្យមក្នុងមួយថ្ងៃ និងសប្តាហ៍ ថ្ងៃសកម្ម ស៊េរីវែងបំផុតនៃថ្ងៃជាប់គ្នា និងគម្លាតវែងបំផុតដែលគ្មាន commit។",
  ],
  s: [{ input: SAMPLE_LOG }, { input: SAMPLE_LOG.split("\n\n").slice(0, 3).join("\n\n") }],
  run: (_o, cs) => {
    const d = needDates(cs).sort((a, b) => a.date.ms - b.date.ms);
    const days = [...new Set(d.map((c) => dayKey(c.date)))].sort();
    const dn = days.map((x) => Date.parse(`${x}T00:00:00Z`) / 86400000);
    let streak = 1;
    let best = 1;
    let gap = 0;
    for (let i = 1; i < dn.length; i += 1) {
      if (dn[i] - dn[i - 1] === 1) {
        streak += 1;
        best = Math.max(best, streak);
      } else streak = 1;
      gap = Math.max(gap, dn[i] - dn[i - 1] - 1);
    }
    const span = Math.max(1, dn[dn.length - 1] - dn[0] + 1);
    return out(
      [
        `Commits: ${d.length} over ${span} days (${days[0]} to ${days[days.length - 1]})`,
        `Per day: ${fixed(d.length / span, 2)}   per week: ${fixed((d.length / span) * 7, 2)}`,
        `Active days: ${days.length} (${((days.length / span) * 100).toFixed(1)}% of the period)`,
        `Longest streak: ${best} day(s)   longest gap: ${gap} day(s)`,
        `Median time between commits: ${duration(median(d.slice(1).map((c, i) => c.date.ms - d[i].date.ms)))}`,
      ].join("\n"),
      "git-frequency.txt",
    );
  },
});

const timeline = logTool({
  kh: "ឧបករណ៍បង្កើត Timeline នៃ Git Commit",
  ov: [
    "Builds a timeline grouped by month: commit count, authors and the notable commits (features and fixes first), as text or Markdown.",
    "បង្កើត timeline ដាក់ជាក្រុមតាមខែ៖ ចំនួន commit អ្នកនិពន្ធ និង commit គួរកត់សម្គាល់ (មុខងារ និងការជួសជុលមុន) ជាអក្សរ ឬ Markdown។",
  ],
  extra: [
    se("format", ["text", "markdown"], "text", "Output format.", "ទ្រង់ទ្រាយលទ្ធផល។"),
    nu("perMonth", 5, 1, 50, "Notable commits per month.", "commit គួរកត់សម្គាល់ក្នុងមួយខែ។"),
  ],
  s: [{ input: SAMPLE_LOG }, { input: SAMPLE_LOG, format: "markdown", perMonth: 2 }],
  run: (o, cs) => {
    const d = needDates(cs);
    const months = [...new Set(d.map((c) => monthKey(c.date)))].sort();
    const md = o.str("format", "text") === "markdown";
    const rank = (c: LogCommit) => (/^feat/.test(c.subject) ? 0 : /^fix/.test(c.subject) ? 1 : 2);
    return out(
      months
        .map((m) => {
          const l = d.filter((c) => monthKey(c.date) === m).sort((a, b) => rank(a) - rank(b) || b.date.ms - a.date.ms);
          return `${md ? "## " : ""}${m}  (${l.length} commits, ${new Set(l.map(authorKey)).size} authors)\n${l
            .slice(0, o.int("perMonth", 5, 1, 50))
            .map((c) => `${md ? "- " : "  "}${dayKey(c.date)} ${c.subject}`)
            .join("\n")}`;
        })
        .join("\n\n"),
      md ? "timeline.md" : "timeline.txt",
      {},
      md ? "text/markdown" : "text/plain",
    );
  },
});

const heatmap = logTool({
  kh: "ឧបករណ៍បង្កើតផែនទីកំដៅការរួមចំណែក Git",
  ov: [
    "Draws a GitHub-style contribution calendar (weeks across, weekdays down) from the commit dates, as text, with the busiest day and the total.",
    "គូរប្រតិទិនការរួមចំណែកបែប GitHub (សប្តាហ៍ឆ្លងកាត់ ថ្ងៃក្នុងសប្តាហ៍ចុះក្រោម) ពីកាលបរិច្ឆេទ commit ជាអក្សរ ជាមួយថ្ងៃមមាញឹកបំផុត និងសរុប។",
  ],
  s: [{ input: SAMPLE_LOG }, { input: SAMPLE_LOG.split("\n\n").slice(0, 5).join("\n\n") }],
  run: (_o, cs) => {
    const d = needDates(cs);
    const per = groupCount(d, (c) => dayKey(c.date));
    const keys = [...per.keys()].sort();
    const start = Date.parse(`${keys[0]}T00:00:00Z`);
    const end = Date.parse(`${keys[keys.length - 1]}T00:00:00Z`);
    const first = new Date(start);
    const startSun = start - first.getUTCDay() * 86400000;
    const weeks = Math.min(60, Math.floor((end - startSun) / 604800000) + 1);
    const max = Math.max(...per.values());
    const rows = [0, 1, 2, 3, 4, 5, 6].map(
      (wd) =>
        `${WEEKDAYS[wd]} ${Array.from({ length: weeks }, (_, w) => heatChar(per.get(new Date(startSun + (w * 7 + wd) * 86400000).toISOString().slice(0, 10)) ?? 0, max)).join("")}`,
    );
    return out(
      [
        `Weeks starting ${new Date(startSun).toISOString().slice(0, 10)} (${weeks} columns)`,
        ...rows,
        "",
        `Legend: ' ' none, '.' few ... '#' most.  Busiest day: ${sortedDesc(per)[0][0]} (${sortedDesc(per)[0][1]} commits).  Total ${d.length}.`,
      ].join("\n"),
      "git-heatmap.txt",
    );
  },
});

const tools: Record<string, GitTool> = {
  "git-log-viewer": viewer,
  "git-log-parser": parser,
  "git-log-formatter": formatter,
  "git-log-filter": filter,
  "git-log-search-tool": search,
  "git-log-statistics-analyzer": statistics,
  "git-shortlog-analyzer": shortlog,
  "git-contributor-statistics-generator": contributors,
  "git-author-statistics-analyzer": author,
  "git-commit-count-calculator": count,
  "git-commit-frequency-calculator": frequency,
  "git-commit-timeline-generator": timeline,
  "git-contribution-heatmap-generator": heatmap,
  ...statisticsMoreTools,
};

export const statisticsTools: Record<string, GitTool> = withRelated(tools);
