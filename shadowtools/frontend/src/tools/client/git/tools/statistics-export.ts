/* Git Statistics & Reporting part 3 (agent A): reports and exports of pasted git output. */
import { allLines, bo, fail, inp, json, line, mk, need, out, se, tx, type GitTool, type Opts } from "../core/git-common";
import { LOG_COMMAND, humanBytes, parseCountObjects } from "../core/git-log";
import { SAMPLE_COUNT_OBJECTS, SAMPLE_LOG } from "../core/a-samples";
import {
  LOG_COLUMNS,
  authorKey,
  csvLine,
  dayKey,
  fileAggregate,
  getLog,
  groupCount,
  logRow,
  logTool,
  monthKey,
  sortedDesc,
  sum,
} from "../core/a-kit";
import { FileOut } from "../../shared/report";
import {} from "../core/clock";

const activityReport = logTool({
  kh: "ឧបករណ៍បង្កើតរបាយការណ៍សកម្មភាពអភិវឌ្ឍន៍",
  ov: [
    "Writes a development activity report in Markdown from a log: summary, contributors, changes by type, busiest files and a monthly table, ready for a status update.",
    "សរសេរសកម្មភាពអភិវឌ្ឍន៍ជា Markdown ពី log៖ សង្ខេប អ្នករួមចំណែក ការផ្លាស់ប្តូរតាមប្រភេទ ឯកសារមមាញឹកបំផុត និងតារាងប្រចាំខែ រួចរាល់សម្រាប់ការធ្វើបច្ចុប្បន្នភាពស្ថានភាព។",
  ],
  extra: [tx("title", "Development activity", "Report title.", "ចំណងជើងរបាយការណ៍។")],
  s: [{ input: SAMPLE_LOG }, { input: SAMPLE_LOG, title: "Sprint 12" }],
  run: (o, cs) => out(markdownReport(line(o, "title", "Development activity"), cs), "activity-report.md", {}, "text/markdown"),
});
function markdownReport(title: string, cs: ReturnType<typeof getLog>["commits"]): string {
  const d = cs.filter((c) => c.date);
  const types = sortedDesc(groupCount(cs, (c) => /^(\w+)(\([^)]*\))?!?:/.exec(c.subject)?.[1] ?? "other"));
  const months = new Map<string, [number, number, number]>();
  for (const c of d) {
    const x = months.get(monthKey(c.date!)) ?? [0, 0, 0];
    months.set(monthKey(c.date!), [x[0] + 1, x[1] + c.added, x[2] + c.deleted]);
  }
  const files = fileAggregate(cs)
    .sort((a, b) => b.commits - a.commits)
    .slice(0, 5);
  return [
    `# ${title}`,
    "",
    `- Commits: ${cs.length} (merges ${cs.filter((c) => c.merge).length})`,
    `- Contributors: ${new Set(cs.map(authorKey)).size}`,
    `- Lines: +${sum(cs.map((c) => c.added))} / -${sum(cs.map((c) => c.deleted))}`,
    d.length
      ? `- Period: ${dayKey(d.reduce((a, b) => (a.date!.ms < b.date!.ms ? a : b)).date!)} to ${dayKey(d.reduce((a, b) => (a.date!.ms > b.date!.ms ? a : b)).date!)}`
      : "",
    "",
    "## Contributors",
    "",
    ...sortedDesc(groupCount(cs, authorKey)).map(([k, v]) => `- ${k.replace(/<[^>]*>/, "").trim()}: ${v} commits`),
    "",
    "## Changes by type",
    "",
    ...types.map(([k, v]) => `- ${k}: ${v}`),
    ...(files.length ? ["", "## Busiest files", "", ...files.map((f) => `- \`${f.path}\` (${f.commits} commits)`)] : []),
    "",
    "## By month",
    "",
    "| month | commits | added | deleted |",
    "| --- | ---: | ---: | ---: |",
    ...[...months].sort().map(([k, [n, a, dl]]) => `| ${k} | ${n} | ${a} | ${dl} |`),
  ]
    .filter((x, i, a) => x !== "" || a[i - 1] !== "")
    .join("\n");
}

const repoReport = mk({
  kind: "parse",
  kh: "ឧបករណ៍បង្កើតរបាយការណ៍ស្ថិតិ Repository",
  sensitive: true,
  ov: [
    "Combines git count-objects -vH (storage) and a git log (activity) into one repository statistics report. Paste the count-objects output, a line with only ---, then the log.",
    "បូកបញ្ចូល git count-objects -vH (ការផ្ទុក) និង git log (សកម្មភាព) ទៅជារបាយការណ៍ស្ថិតិ repository មួយ។ បិទភ្ជាប់លទ្ធផល count-objects បន្ទាត់ដែលមានតែ --- បន្ទាប់មក log។",
  ],
  limPlus: [
    `Input commands: git count-objects -vH, then ${LOG_COMMAND}`,
    `ពាក្យបញ្ជាសម្រាប់ធាតុចូល៖ git count-objects -vH បន្ទាប់មក ${LOG_COMMAND}`,
  ],
  opts: [inp("count-objects output, a line with only ---, then the git log.", "លទ្ធផល count-objects បន្ទាត់ដែលមានតែ --- បន្ទាប់មក git log។")],
  s: [
    { input: `${SAMPLE_COUNT_OBJECTS}\n---\n${SAMPLE_LOG}` },
    { input: `${SAMPLE_COUNT_OBJECTS}\n---\n${SAMPLE_LOG.split("\n\n").slice(0, 3).join("\n\n")}` },
  ],
  refs: ["git-count-objects", "git-log"],
  run: (_o, text) => {
    const parts = need(text).split(/^\s*---\s*$/m);
    if (parts.length < 2) fail("aTwoBlocks");
    const co = parseCountObjects(allLines(parts[0]));
    const cs = getLog(parts[1]).commits;
    return out(
      [
        markdownReport("Repository statistics", cs),
        "",
        "## Storage",
        "",
        `- Loose objects: ${co.count ?? 0} (${humanBytes(co.size ?? 0)})`,
        `- Packed objects: ${co["in-pack"] ?? 0} in ${co.packs ?? 0} pack(s) (${humanBytes(co["size-pack"] ?? 0)})`,
        `- Prunable: ${co["prune-packable"] ?? 0}, garbage: ${co.garbage ?? 0}`,
        (co.count ?? 0) > 5000 || (co["size-garbage"] ?? 0) > 0
          ? "- Suggestion: run git gc (preview with git count-objects -vH first)."
          : "- Storage looks tidy.",
      ].join("\n"),
      "repository-report.md",
      {},
      "text/markdown",
    );
  },
});

const toJson = logTool({
  kh: "ឧបករណ៍បម្លែង Git Log ទៅ JSON",
  ov: [
    "Converts git log output to a JSON array with hash, author, email, date, subject, files, lines and per-file numstat.",
    "បម្លែងលទ្ធផល git log ទៅជា JSON array ជាមួយ hash អ្នកនិពន្ធ អ៊ីមែល កាលបរិច្ឆេទ ប្រធានបទ ឯកសារ បន្ទាត់ និង numstat ក្នុងមួយឯកសារ។",
  ],
  extra: [bo("files", true, "Include the per-file numstat.", "រួមបញ្ចូល numstat ក្នុងមួយឯកសារ។")],
  s: [{ input: SAMPLE_LOG, files: false }, { input: SAMPLE_ONELINEJ() }],
  run: (o, cs) =>
    out(
      json(
        cs.map((c) => ({
          hash: c.hash,
          author: c.author,
          email: c.email,
          date: c.dateRaw,
          subject: c.subject,
          merge: c.merge,
          added: c.added,
          deleted: c.deleted,
          ...(o.bool("files", true) ? { files: c.files } : {}),
        })),
      ),
      "git-log.json",
      {},
      "application/json",
    ),
});
function SAMPLE_ONELINEJ(): string {
  return "1a2b3c4 feat: one\n2b3c4d5 fix: two";
}

const toCsv = logTool({
  kh: "ឧបករណ៍បម្លែង Git Log ទៅ CSV",
  ov: [
    "Converts git log output to CSV with a header row; cells that start with = + - @ get an apostrophe so spreadsheets do not run them as formulas.",
    "បម្លែងលទ្ធផល git log ទៅជា CSV ជាមួយជួរក្បាល៖ ក្រឡាដែលចាប់ផ្តើមដោយ = + - @ ទទួលសញ្ញា apostrophe ដើម្បីកុំឲ្យសៀវភៅបញ្ជីដំណើរការវាជារូបមន្ត។",
  ],
  s: [{ input: SAMPLE_LOG }, { input: '1a2b3c4 =cmd|bad\n2b3c4d5 fix: "quoted", comma' }],
  run: (_o, cs) => out([csvLine(LOG_COLUMNS), ...cs.map((c) => csvLine(logRow(c)))].join("\n"), "git-log.csv", {}, "text/csv"),
});

const toExcel = logTool({
  kh: "ឧបករណ៍បម្លែង Git Log ទៅ Excel",
  ov: [
    "Converts git log output to an .xlsx workbook (one sheet, header row, frozen header) made in the browser; cells that start with = + - @ are stored as text.",
    "បម្លែងលទ្ធផល git log ទៅជាសៀវភៅការងារ .xlsx (សន្លឹកមួយ ជួរក្បាល ក្បាលជាប់) ដែលបង្កើតក្នុងកម្មវិធីរុករក៖ ក្រឡាដែលចាប់ផ្តើមដោយ = + - @ ត្រូវបានរក្សាទុកជាអត្ថបទ។",
  ],
  limPlus: ["At most 100,000 rows; the file is made with the exceljs library.", "អតិបរមា 100,000 ជួរ ឯកសារត្រូវបានបង្កើតដោយបណ្ណាល័យ exceljs។"],
  extra: [
    tx("sheetName", "git log", "Worksheet name (31 characters, no : \\ / ? * [ ]).", "ឈ្មោះសន្លឹកការងារ (31 តួអក្សរ គ្មាន : \\ / ? * [ ])។"),
  ],
  s: [{ input: SAMPLE_LOG }, { input: SAMPLE_LOG, sheetName: "Commits" }],
  run: async (o: Opts, cs) => {
    const ExcelJS = (await import("exceljs")).default;
    const wb = new ExcelJS.Workbook();
    let name =
      line(o, "sheetName", "git log")
        .replace(/[:\\/?*[\]]/g, " ")
        .slice(0, 31) || "git log";
    if (name.toLowerCase() === "history") name = "History log";
    const ws = wb.addWorksheet(name);
    ws.columns = LOG_COLUMNS.map((c) => ({ header: c, key: c, width: c === "subject" ? 60 : c === "hash" ? 42 : 18 }));
    ws.getRow(1).font = { bold: true };
    ws.views = [{ state: "frozen", ySplit: 1 }];
    for (const c of cs.slice(0, 100_000)) ws.addRow(logRow(c).map((v) => (typeof v === "string" && /^[=+\-@]/.test(v) ? `'${v}` : v)));
    const buf = await wb.xlsx.writeBuffer();
    return new FileOut(
      new Blob([buf as ArrayBuffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
      "git-log.xlsx",
      { rows: Math.min(cs.length, 100_000), columns: LOG_COLUMNS.length, sheet: name },
    );
  },
});

const exporter = logTool({
  kh: "ឧបករណ៍នាំចេញស្ថិតិ Git",
  ov: [
    "Exports the statistics of a log (summary, per author, per month) as JSON, CSV or Markdown for dashboards or reports.",
    "នាំចេញស្ថិតិនៃ log (សង្ខេប ក្នុងមួយអ្នកនិពន្ធ ក្នុងមួយខែ) ជា JSON, CSV ឬ Markdown សម្រាប់ផ្ទាំងគ្រប់គ្រង ឬរបាយការណ៍។",
  ],
  extra: [se("format", ["json", "csv", "markdown"], "json", "Export format.", "ទ្រង់ទ្រាយនាំចេញ។")],
  s: [
    { input: SAMPLE_LOG, format: "json" },
    { input: SAMPLE_LOG, format: "csv" },
  ],
  run: (o, cs) => {
    const authors = sortedDesc(groupCount(cs, authorKey)).map(([k, v]) => ({
      author: k,
      commits: v,
      added: sum(cs.filter((c) => authorKey(c) === k).map((c) => c.added)),
      deleted: sum(cs.filter((c) => authorKey(c) === k).map((c) => c.deleted)),
    }));
    const months = [
      ...groupCount(
        cs.filter((c) => c.date),
        (c) => monthKey(c.date!),
      ),
    ]
      .sort()
      .map(([k, v]) => ({ month: k, commits: v }));
    const summary = {
      commits: cs.length,
      authors: authors.length,
      added: sum(cs.map((c) => c.added)),
      deleted: sum(cs.map((c) => c.deleted)),
      merges: cs.filter((c) => c.merge).length,
    };
    const f = o.str("format", "json");
    if (f === "csv")
      return out(
        [
          csvLine(["section", "key", "commits", "added", "deleted"]),
          ...authors.map((a) => csvLine(["author", a.author, a.commits, a.added, a.deleted])),
          ...months.map((m) => csvLine(["month", m.month, m.commits, "", ""])),
        ].join("\n"),
        "git-statistics.csv",
        {},
        "text/csv",
      );
    if (f === "markdown")
      return out(
        [
          `# Git statistics`,
          "",
          ...Object.entries(summary).map(([k, v]) => `- ${k}: ${v}`),
          "",
          "| author | commits | added | deleted |",
          "| --- | ---: | ---: | ---: |",
          ...authors.map((a) => `| ${a.author.replace(/\|/g, "\\|")} | ${a.commits} | ${a.added} | ${a.deleted} |`),
          "",
          "| month | commits |",
          "| --- | ---: |",
          ...months.map((m) => `| ${m.month} | ${m.commits} |`),
        ].join("\n"),
        "git-statistics.md",
        {},
        "text/markdown",
      );
    return out(json({ summary, authors, months }), "git-statistics.json", {}, "application/json");
  },
});

export const statisticsExportTools: Record<string, GitTool> = {
  "git-development-activity-report-generator": activityReport,
  "git-repository-statistics-report-generator": repoReport,
  "git-log-to-json-converter": toJson,
  "git-log-to-csv-converter": toCsv,
  "git-log-to-excel-converter": toExcel,
  "git-statistics-exporter": exporter,
};
