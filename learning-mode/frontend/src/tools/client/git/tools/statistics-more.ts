/* Git Statistics & Reporting part 2 (agent A): files, churn, ownership, blame, growth, releases, review metrics, reports and exports. */
import { allLines, bo, fail, inp, mk, need, nu, out, readLines, se, table, type GitTool } from "../core/git-common";
import { humanBytes, parseBlame, parseGitDate } from "../core/git-log";
import { SAMPLE_BLAME, SAMPLE_LOG, SAMPLE_LSTREE, SAMPLE_MR_JSON, SAMPLE_PR_JSON } from "../core/a-samples";
import {
  BRANCH_REF_COMMAND,
  SAMPLE_BRANCH_REFS,
  SAMPLE_TAGS,
  TAG_COMMAND,
  authorKey,
  bar,
  dayKey,
  duration,
  fileAggregate,
  fixed,
  groupCount,
  logTool,
  mean,
  median,
  monthKey,
  needDates,
  parseBranchRefs,
  parseTagLines,
  percentile,
  sortedDesc,
  sum,
} from "../core/a-kit";
import {} from "../../shared/report";
import { now } from "../core/clock";

const fileFreq = logTool({
  kh: "ឧបករណ៍វិភាគភាពញឹកញាប់នៃការផ្លាស់ប្តូរឯកសារ",
  ov: [
    "Ranks files by how many commits changed them (hot spots), with the authors involved and the lines changed. Files that change often and have many authors tend to be the risky ones.",
    "ចាត់ថ្នាក់ឯកសារតាមចំនួន commit ដែលបានផ្លាស់ប្តូរវា (ចំណុចក្តៅ) ជាមួយអ្នកនិពន្ធដែលពាក់ព័ន្ធ និងបន្ទាត់ដែលបានផ្លាស់ប្តូរ។ ឯកសារដែលផ្លាស់ប្តូរញឹកញាប់ និងមានអ្នកនិពន្ធច្រើនតែជាឯកសារដែលមានហានិភ័យ។",
  ],
  extra: [nu("top", 15, 1, 500, "How many files to list.", "ចំនួនឯកសារដែលត្រូវរាយ។")],
  s: [{ input: SAMPLE_LOG }, { input: SAMPLE_LOG, top: 3 }],
  run: (o, cs) => {
    const f = fileAggregate(cs);
    if (!f.length) fail("aNothing", { expected: "numstat lines (use the tab separated format with --numstat)" });
    return out(
      table(
        ["file", "commits", "authors", "added", "deleted"],
        f
          .sort((a, b) => b.commits - a.commits || a.path.localeCompare(b.path))
          .slice(0, o.int("top", 15, 1, 500))
          .map((x) => [x.path, x.commits, x.authors.size, x.added, x.deleted]),
      ),
      "git-file-frequency.txt",
    );
  },
});

const churn = logTool({
  kh: "ឧបករណ៍វិភាគ Code Churn របស់ Git",
  ov: [
    "Measures code churn: lines added plus deleted per file and per month, and the churn ratio (deleted divided by added) that shows rewriting versus growth.",
    "វាស់ code churn៖ បន្ទាត់ដែលបានបន្ថែមបូកលុបក្នុងមួយឯកសារ និងមួយខែ និងសមាមាត្រ churn (លុបចែកនឹងបន្ថែម) ដែលបង្ហាញការសរសេរឡើងវិញធៀបនឹងការលូតលាស់។",
  ],
  extra: [nu("top", 10, 1, 500, "How many files to list.", "ចំនួនឯកសារដែលត្រូវរាយ។")],
  s: [{ input: SAMPLE_LOG }, { input: SAMPLE_LOG, top: 3 }],
  run: (o, cs) => {
    const f = fileAggregate(cs);
    if (!f.length) fail("aNothing", { expected: "numstat lines" });
    const months = new Map<string, [number, number]>();
    for (const c of needDates(cs)) {
      const m = months.get(monthKey(c.date)) ?? [0, 0];
      months.set(monthKey(c.date), [m[0] + c.added, m[1] + c.deleted]);
    }
    const A = sum(cs.map((c) => c.added));
    const D = sum(cs.map((c) => c.deleted));
    return out(
      [
        `Total: +${A} -${D}  churn ${A + D}  ratio deleted/added ${fixed(D / Math.max(1, A), 2)} (near 1 = mostly rewriting)`,
        "",
        "Files by churn:",
        table(
          ["file", "churn", "added", "deleted", "commits"],
          f
            .sort((a, b) => b.added + b.deleted - (a.added + a.deleted))
            .slice(0, o.int("top", 10))
            .map((x) => [x.path, x.added + x.deleted, x.added, x.deleted, x.commits]),
        ),
        "",
        "By month:",
        ...[...months].sort().map(([k, [a, d]]) => `  ${k}  +${a} -${d}`),
      ].join("\n"),
      "git-churn.txt",
    );
  },
});

const linesTool = (kind: "added" | "deleted") =>
  logTool({
    kh: kind === "added" ? "ឧបករណ៍គណនាបន្ទាត់ដែលបានបន្ថែម" : "ឧបករណ៍គណនាបន្ទាត់ដែលបានលុប",
    ov:
      kind === "added"
        ? [
            "Totals the lines added in a log, grouped by author, file or month. Binary files count as 0.",
            "បូកបន្ទាត់ដែលបានបន្ថែមក្នុង log ដាក់ជាក្រុមតាមអ្នកនិពន្ធ ឯកសារ ឬខែ។ ឯកសារ binary រាប់ជា 0។",
          ]
        : [
            "Totals the lines deleted in a log, grouped by author, file or month. Binary files count as 0.",
            "បូកបន្ទាត់ដែលបានលុបក្នុង log ដាក់ជាក្រុមតាមអ្នកនិពន្ធ ឯកសារ ឬខែ។ ឯកសារ binary រាប់ជា 0។",
          ],
    extra: [
      se("by", ["author", "file", "month"], "author", "Group by.", "ដាក់ជាក្រុមតាម។"),
      nu("top", 15, 1, 500, "Rows to list.", "ជួរដែលត្រូវរាយ។"),
    ],
    s: [
      { input: SAMPLE_LOG, by: "author" },
      { input: SAMPLE_LOG, by: "file", top: 4 },
    ],
    run: (o, cs) => {
      const by = o.str("by", "author") ?? "author";
      const m = new Map<string, number>();
      const add = (k: string, n: number) => m.set(k, (m.get(k) ?? 0) + n);
      for (const c of cs) {
        if (by === "file") for (const f of c.files) add(f.path, f[kind]);
        else if (by === "month") {
          if (c.date) add(monthKey(c.date), c[kind]);
        } else add(authorKey(c), c[kind]);
      }
      const rows = by === "month" ? [...m].sort() : sortedDesc(m).slice(0, o.int("top", 15));
      const total = sum(cs.map((c) => c[kind]));
      return out(
        [
          `Total lines ${kind}: ${total}`,
          "",
          ...rows.map(([k, v]) => `${String(v).padStart(7)} ${total ? `${((v / total) * 100).toFixed(0).padStart(3)}%` : ""} ${k}`),
        ].join("\n"),
        `git-lines-${kind}.txt`,
      );
    },
  });

const ownership = logTool({
  kh: "ឧបករណ៍វិភាគភាពជាម្ចាស់ឯកសាររបស់ Git",
  ov: [
    "Finds the main owner of each file by commits and shows the ownership share and how many authors touched it. Files with one author have a bus-factor risk.",
    "រកម្ចាស់សំខាន់នៃឯកសារនីមួយៗតាម commit ហើយបង្ហាញចំណែកភាពជាម្ចាស់ និងចំនួនអ្នកនិពន្ធដែលបានប៉ះវា។ ឯកសារដែលមានអ្នកនិពន្ធតែម្នាក់មានហានិភ័យ bus-factor។",
  ],
  extra: [nu("top", 15, 1, 500, "How many files to list.", "ចំនួនឯកសារដែលត្រូវរាយ។")],
  s: [{ input: SAMPLE_LOG }, { input: SAMPLE_LOG, top: 4 }],
  run: (o, cs) => {
    const f = fileAggregate(cs);
    if (!f.length) fail("aNothing", { expected: "numstat lines" });
    const rows = f
      .sort((a, b) => b.commits - a.commits || a.path.localeCompare(b.path))
      .slice(0, o.int("top", 15))
      .map((x) => {
        const [k, v] = sortedDesc(x.authors)[0];
        return [x.path, k, `${((v / x.commits) * 100).toFixed(0)}%`, x.authors.size, x.authors.size === 1 ? "single author" : ""];
      });
    return out(table(["file", "main owner", "share", "authors", "risk"], rows), "git-ownership.txt");
  },
});

const blameViewer = mk({
  kind: "parse",
  kh: "ឧបករណ៍មើលលទ្ធផល Git Blame",
  sensitive: true,
  ov: [
    "Shows git blame output (default or --porcelain) as a clean table of line number, author, date, short hash and content, merging runs of lines by the same commit.",
    "បង្ហាញលទ្ធផល git blame (លំនាំដើម ឬ --porcelain) ជាតារាងស្អាតនៃលេខបន្ទាត់ អ្នកនិពន្ធ កាលបរិច្ឆេទ hash ខ្លី និងមាតិកា ដោយបញ្ចូលគ្នានូវការរត់នៃបន្ទាត់ដោយ commit ដូចគ្នា។",
  ],
  limPlus: [
    "Input command: git blame <file>   (or git blame --porcelain <file>)",
    "ពាក្យបញ្ជាសម្រាប់ធាតុចូល៖ git blame <file> (ឬ git blame --porcelain <file>)",
  ],
  opts: [inp("Output of git blame.", "លទ្ធផលនៃ git blame។"), nu("limit", 200, 1, 10000, "Maximum lines shown.", "បន្ទាត់អតិបរមាដែលបង្ហាញ។")],
  s: [{ input: SAMPLE_BLAME }, { input: SAMPLE_BLAME, limit: 2 }],
  refs: ["git-blame", "git-cli"],
  run: (o, text) => {
    const b = parseBlame(allLines(text));
    if (!b.length) fail("aNothing", { expected: "git blame output" });
    let prev = "";
    return out(
      table(
        ["line", "commit", "author", "date", "content"],
        b.slice(0, o.int("limit", 200)).map((x) => {
          const same = x.hash === prev;
          prev = x.hash;
          return [
            x.line,
            same ? "" : x.hash.slice(0, 7),
            same ? "" : x.author,
            same || x.time === null ? "" : new Date(x.time).toISOString().slice(0, 10),
            x.content.slice(0, 80),
          ];
        }),
      ),
      "git-blame.txt",
    );
  },
});

const blameStats = mk({
  kind: "parse",
  kh: "ឧបករណ៍វិភាគស្ថិតិ Git Blame",
  sensitive: true,
  ov: [
    "Counts lines per author from git blame output with share and the age of the oldest and newest line, which shows who owns the current code.",
    "រាប់បន្ទាត់ក្នុងមួយអ្នកនិពន្ធពីលទ្ធផល git blame ជាមួយចំណែក និងអាយុនៃបន្ទាត់ចាស់បំផុត និងថ្មីបំផុត ដែលបង្ហាញថាអ្នកណាជាម្ចាស់កូដបច្ចុប្បន្ន។",
  ],
  limPlus: ["Input command: git blame <file>", "ពាក្យបញ្ជាសម្រាប់ធាតុចូល៖ git blame <file>"],
  opts: [inp("Output of git blame (one or more files pasted together).", "លទ្ធផលនៃ git blame (ឯកសារមួយ ឬច្រើនបិទភ្ជាប់ជាមួយគ្នា)។")],
  s: [{ input: SAMPLE_BLAME }, { input: `${SAMPLE_BLAME}\n${SAMPLE_BLAME.split("\n").slice(1, 3).join("\n")}` }],
  refs: ["git-blame", "git-cli"],
  run: (_o, text) => {
    const b = parseBlame(allLines(text));
    if (!b.length) fail("aNothing", { expected: "git blame output" });
    const by = new Map<string, typeof b>();
    for (const x of b) by.set(x.author, [...(by.get(x.author) ?? []), x]);
    const t0 = now();
    return out(
      `${table(
        ["author", "lines", "share", "oldest line", "newest line"],
        [...by]
          .sort((a, c) => c[1].length - a[1].length)
          .map(([k, l]) => {
            const ts = l.map((x) => x.time).filter((x): x is number => x !== null);
            return [
              k,
              l.length,
              `${((l.length / b.length) * 100).toFixed(1)}%`,
              ts.length ? `${Math.floor((t0 - Math.min(...ts)) / 86400000)} days` : "-",
              ts.length ? `${Math.floor((t0 - Math.max(...ts)) / 86400000)} days` : "-",
            ];
          }),
      )}\n\nAges are counted from today; ${b.length} lines in total.`,
      "git-blame-stats.txt",
    );
  },
});

const growth = logTool({
  kh: "ឧបករណ៍វិភាគការលូតលាស់របស់ Repository",
  ov: [
    "Shows how a repository grew month by month: commits, lines added and deleted, net growth and the running total of lines (from numstat, so it is an estimate of text lines).",
    "បង្ហាញពីរបៀបដែល repository លូតលាស់ខែតាមខែ៖ commit បន្ទាត់ដែលបានបន្ថែម និងលុប ការលូតលាស់សុទ្ធ និងសរុបបន្ទាត់ជាបន្តបន្ទាប់ (ពី numstat ដូច្នេះវាជាការប៉ាន់ស្មានបន្ទាត់អត្ថបទ)។",
  ],
  s: [{ input: SAMPLE_LOG }, { input: SAMPLE_LOG.split("\n\n").slice(0, 4).join("\n\n") }],
  run: (_o, cs) => {
    const d = needDates(cs);
    const m = new Map<string, [number, number, number]>();
    for (const c of d) {
      const x = m.get(monthKey(c.date)) ?? [0, 0, 0];
      m.set(monthKey(c.date), [x[0] + 1, x[1] + c.added, x[2] + c.deleted]);
    }
    let run = 0;
    const rows = [...m].sort().map(([k, [n, a, dl]]) => {
      run += a - dl;
      return [k, n, a, dl, a - dl, run];
    });
    return out(table(["month", "commits", "added", "deleted", "net", "running total"], rows), "git-growth.txt");
  },
});

const largeFiles = mk({
  kind: "parse",
  kh: "ឧបករណ៍វិភាគឯកសារធំរបស់ Git",
  sensitive: true,
  ov: [
    "Finds the largest files from git ls-tree -r -l HEAD: sizes, share of the tree, totals per extension and files above a threshold that may belong in Git LFS or outside Git.",
    "រកឯកសារធំបំផុតពី git ls-tree -r -l HEAD៖ ទំហំ ចំណែកនៃ tree សរុបក្នុងមួយផ្នែកបន្ថែម និងឯកសារលើសកម្រិតដែលអាចនៅក្នុង Git LFS ឬក្រៅ Git។",
  ],
  limPlus: [
    "Input command: git ls-tree -r -l HEAD   (sizes of the current tree; history can hold larger deleted blobs)",
    "ពាក្យបញ្ជាសម្រាប់ធាតុចូល៖ git ls-tree -r -l HEAD (ទំហំនៃ tree បច្ចុប្បន្ន ប្រវត្តិអាចមាន blob ដែលបានលុបធំជាង)",
  ],
  opts: [
    inp("Output of git ls-tree -r -l HEAD.", "លទ្ធផលនៃ git ls-tree -r -l HEAD។"),
    nu("thresholdKb", 1024, 1, 10_000_000, "Report files larger than this many KiB.", "រាយការណ៍ឯកសារធំជាងចំនួន KiB នេះ។"),
    nu("top", 10, 1, 500, "How many files to list.", "ចំនួនឯកសារដែលត្រូវរាយ។"),
  ],
  s: [{ input: SAMPLE_LSTREE }, { input: SAMPLE_LSTREE, thresholdKb: 100, top: 3 }],
  refs: ["git-lfs", "git-cli"],
  run: (o, text) => {
    const files = allLines(text)
      .map((l) => /^\d+ blob [0-9a-f]+\s+(\d+)\t(.+)$/.exec(l))
      .filter((m): m is RegExpExecArray => m !== null)
      .map((m) => ({ size: Number(m[1]), path: m[2] }));
    if (!files.length) fail("aNothing", { expected: "git ls-tree -r -l output" });
    const total = sum(files.map((f) => f.size));
    const ext = new Map<string, number>();
    for (const f of files)
      ext.set(/\.[^./]+$/.exec(f.path)?.[0] ?? "(none)", (ext.get(/\.[^./]+$/.exec(f.path)?.[0] ?? "(none)") ?? 0) + f.size);
    const big = files.filter((f) => f.size > o.int("thresholdKb", 1024) * 1024);
    return out(
      [
        `${files.length} files, ${humanBytes(total)} in the tree`,
        "",
        table(
          ["size", "share", "file"],
          [...files]
            .sort((a, b) => b.size - a.size)
            .slice(0, o.int("top", 10))
            .map((f) => [humanBytes(f.size), `${((f.size / Math.max(1, total)) * 100).toFixed(1)}%`, f.path]),
        ),
        "",
        "By extension:",
        ...sortedDesc(ext)
          .slice(0, 8)
          .map(([k, v]) => `  ${k.padEnd(10)} ${humanBytes(v)}`),
        "",
        big.length
          ? `Above ${o.int("thresholdKb", 1024)} KiB: ${big.map((f) => f.path).join(", ")} (consider Git LFS: git lfs track)`
          : `Nothing above ${o.int("thresholdKb", 1024)} KiB.`,
      ].join("\n"),
      "git-large-files.txt",
    );
  },
});

const branchActivity = mk({
  kind: "parse",
  kh: "ឧបករណ៍វិភាគសកម្មភាព Branch របស់ Git",
  sensitive: true,
  ov: [
    "Shows which branches are active: last commit age bucket (today, week, month, quarter, older), author and tracking state from git for-each-ref output.",
    "បង្ហាញ branch ណាសកម្ម៖ ក្រុមអាយុ commit ចុងក្រោយ (ថ្ងៃនេះ សប្តាហ៍ ខែ ត្រីមាស ចាស់ជាង) អ្នកនិពន្ធ និងស្ថានភាព tracking ពីលទ្ធផល git for-each-ref។",
  ],
  limPlus: [`Input command: ${BRANCH_REF_COMMAND}`, `ពាក្យបញ្ជាសម្រាប់ធាតុចូល៖ ${BRANCH_REF_COMMAND}`],
  opts: [inp("Output of the for-each-ref command.", "លទ្ធផលនៃពាក្យបញ្ជា for-each-ref។")],
  s: [{ input: SAMPLE_BRANCH_REFS }, { input: SAMPLE_BRANCH_REFS.split("\n").slice(0, 3).join("\n") }],
  refs: ["git-for-each-ref", "git-branch"],
  run: (_o, text) => {
    const t0 = now();
    const rows = parseBranchRefs(text)
      .filter((b) => b.date)
      .map((b) => ({ b, age: (t0 - b.date!.ms) / 86400000 }))
      .sort((a, c) => a.age - c.age);
    const bucket = (a: number) => (a < 1 ? "today" : a < 7 ? "this week" : a < 31 ? "this month" : a < 92 ? "this quarter" : "older");
    const g = groupCount(rows, (r) => bucket(r.age));
    return out(
      [
        table(
          ["branch", "last commit (days ago)", "bucket", "author", "tracking"],
          rows.map(({ b, age }) => [b.name, Math.max(0, Math.floor(age)), bucket(age), b.author, b.track || b.upstream || "-"]),
        ),
        "",
        ...["today", "this week", "this month", "this quarter", "older"].map((k) => `${k.padEnd(13)} ${g.get(k) ?? 0}`),
      ].join("\n"),
      "git-branch-activity.txt",
    );
  },
});

const releaseFreq = mk({
  kind: "parse",
  kh: "ឧបករណ៍វិភាគភាពញឹកញាប់នៃការចេញផ្សាយ",
  ov: [
    "Measures release cadence from tag dates: releases per month, the interval between releases (mean, median, longest) and the latest release.",
    "វាស់ចង្វាក់ចេញផ្សាយពីកាលបរិច្ឆេទ tag៖ ការចេញផ្សាយក្នុងមួយខែ ចន្លោះរវាងការចេញផ្សាយ (មធ្យម មធ្យមភាគ វែងបំផុត) និងការចេញផ្សាយចុងក្រោយ។",
  ],
  limPlus: [`Input command: ${TAG_COMMAND}`, `ពាក្យបញ្ជាសម្រាប់ធាតុចូល៖ ${TAG_COMMAND}`],
  opts: [
    inp("Output of the for-each-ref command for tags.", "លទ្ធផលនៃពាក្យបញ្ជា for-each-ref សម្រាប់ tag។"),
    bo(
      "stableOnly",
      true,
      "Ignore pre-release tags (names with a hyphen after the version).",
      "មិនអើពើ tag pre-release (ឈ្មោះដែលមានសហសញ្ញាបន្ទាប់ពីជំនាន់)។",
    ),
  ],
  s: [{ input: SAMPLE_TAGS }, { input: SAMPLE_TAGS, stableOnly: false }],
  refs: ["git-tag", "semver"],
  run: (o, text) => {
    const t = parseTagLines(text)
      .filter((x) => x.date && (!o.bool("stableOnly", true) || !/^v?\d+\.\d+\.\d+-/.test(x.name)))
      .sort((a, b) => a.date!.ms - b.date!.ms);
    if (t.length < 2) fail("aNothing", { expected: "at least two dated tags" });
    const gaps = t.slice(1).map((x, i) => x.date!.ms - t[i].date!.ms);
    const perMonth = groupCount(t, (x) => monthKey(x.date!));
    return out(
      [
        `Releases: ${t.length} between ${dayKey(t[0].date!)} and ${dayKey(t[t.length - 1].date!)}`,
        `Interval: mean ${duration(mean(gaps))}, median ${duration(median(gaps))}, longest ${duration(Math.max(...gaps))}, shortest ${duration(Math.min(...gaps))}`,
        `Latest: ${t[t.length - 1].name}`,
        "",
        "Per month:",
        ...[...perMonth].sort().map(([k, v]) => `  ${k} ${v} ${bar(v, Math.max(...perMonth.values()), 20)}`),
      ].join("\n"),
      "git-release-frequency.txt",
    );
  },
});

/** Lines `id,start,end` (ISO dates) to durations. */
const leadTime = mk({
  kind: "calc",
  kh: "ឧបករណ៍គណនា Lead Time របស់ Git",
  ov: [
    "Calculates lead time from rows of id, start and end timestamps (for example first commit and merge time): mean, median, 90th percentile, the slowest items and a histogram.",
    "គណនា lead time ពីជួរនៃ id ពេលចាប់ផ្តើម និងពេលបញ្ចប់ (ឧទាហរណ៍ commit ដំបូង និងពេលវេលា merge)៖ មធ្យម មធ្យមភាគ ភាគរយទី 90 ធាតុយឺតបំផុត និងអ៊ីស្តូក្រាម។",
  ],
  opts: [
    inp(
      "One row per item: id,start,end with ISO 8601 times. Lines starting with # are ignored.",
      "មួយជួរក្នុងមួយធាតុ៖ id,start,end ជាមួយពេល ISO 8601។ បន្ទាត់ចាប់ផ្តើមដោយ # ត្រូវបានមិនអើពើ។",
    ),
  ],
  s: [
    {
      input:
        "PR-1,2026-01-02T09:00:00Z,2026-01-03T15:00:00Z\nPR-2,2026-01-05T10:00:00Z,2026-01-05T16:30:00Z\nPR-3,2026-01-08T08:00:00Z,2026-01-14T08:00:00Z",
    },
    { input: "a,2026-01-01T00:00:00+02:00,2026-01-01T06:00:00+02:00\nb,2026-01-01T00:00:00Z,2026-01-04T00:00:00Z" },
  ],
  refs: ["git-log", "git-cli"],
  run: (_o, text) => {
    const items = readLines(text).map((l) => {
      const [id, a, b] = l.split(",").map((x) => x.trim());
      const s = parseGitDate(a ?? "");
      const e = parseGitDate(b ?? "");
      if (!id || !s || !e) fail("aBadValue", { name: l.slice(0, 40) });
      return { id, ms: e.ms - s.ms };
    });
    if (items.some((x) => x.ms < 0)) fail("aBadValue", { name: "end before start" });
    const ms = items.map((x) => x.ms);
    return out(
      [
        `Items: ${items.length}`,
        `Mean ${duration(mean(ms))}   median ${duration(median(ms))}   90th percentile ${duration(percentile(ms, 0.9))}   max ${duration(Math.max(...ms))}`,
        "",
        "Slowest:",
        ...[...items]
          .sort((a, b) => b.ms - a.ms)
          .slice(0, 5)
          .map((x) => `  ${x.id.padEnd(12)} ${duration(x.ms)}`),
        "",
        "Histogram:",
        ...[
          ["under 4h", 4],
          ["under 1 day", 24],
          ["under 3 days", 72],
          ["under 1 week", 168],
          ["longer", Infinity],
        ].map(([k, h], i, arr) => {
          const lo = i ? (arr[i - 1][1] as number) : 0;
          const n = ms.filter((x) => x / 3600000 >= lo && x / 3600000 < (h as number)).length;
          return `  ${String(k).padEnd(13)} ${String(n).padStart(3)} ${bar(n, items.length, 20)}`;
        }),
      ].join("\n"),
      "git-lead-time.txt",
    );
  },
});

function reviewMetrics(text: string, kind: "pr" | "mr"): string {
  let data: unknown;
  try {
    data = JSON.parse(need(text));
  } catch {
    fail("aNothing", { expected: kind === "pr" ? "JSON from gh pr list --json ..." : "JSON from the GitLab merge requests API" });
  }
  if (!Array.isArray(data) || !data.length) fail("aNothing", { expected: "a JSON array with at least one item" });
  const s = (v: unknown): string => (typeof v === "string" ? v : "");
  const items = (data as Record<string, unknown>[]).slice(0, 20000).map((x) => {
    const au = x.author as Record<string, unknown> | undefined;
    const created = parseGitDate(s(x.createdAt) || s(x.created_at));
    const merged = parseGitDate(s(x.mergedAt) || s(x.merged_at));
    const closed = parseGitDate(s(x.closedAt) || s(x.closed_at));
    const state = kind === "mr" ? s(x.state) : merged ? "merged" : closed ? "closed" : "open";
    return {
      author: s(au?.login) || s(au?.username) || "(unknown)",
      created,
      merged,
      state: state === "opened" ? "open" : state,
      size: kind === "pr" ? Number(x.additions ?? 0) + Number(x.deletions ?? 0) : Number(x.changes_count ?? 0),
      reviews: Array.isArray(x.reviews) ? x.reviews.length : 0,
    };
  });
  const ttm = items.filter((i) => i.merged && i.created).map((i) => i.merged!.ms - i.created!.ms);
  const n = (st: string) => items.filter((i) => i.state === st).length;
  const sizes = items.map((i) => i.size);
  const by = groupCount(items, (i) => i.author);
  return [
    `${kind === "pr" ? "Pull requests" : "Merge requests"}: ${items.length}  merged ${n("merged")}  closed unmerged ${n("closed")}  open ${n("open")}`,
    `Merge rate: ${((n("merged") / items.length) * 100).toFixed(0)}%`,
    ttm.length
      ? `Time to merge: mean ${duration(mean(ttm))}, median ${duration(median(ttm))}, 90th percentile ${duration(percentile(ttm, 0.9))}`
      : "Time to merge: no merged items",
    `Size (${kind === "pr" ? "lines changed" : "files changed"}): median ${fixed(median(sizes))}, largest ${Math.max(...sizes)}`,
    kind === "pr"
      ? `Reviews per item: ${fixed(mean(items.map((i) => i.reviews)), 2)}   without review: ${items.filter((i) => !i.reviews).length}`
      : "",
    "",
    "By author:",
    ...sortedDesc(by)
      .slice(0, 10)
      .map(([k, v]) => `  ${String(v).padStart(3)} ${k}`),
  ]
    .filter((x) => x !== "")
    .join("\n");
}
const prMetrics = mk({
  kind: "calc",
  kh: "ឧបករណ៍គណនាមេត្រិក Pull Request",
  sensitive: true,
  ov: [
    "Calculates pull request metrics from JSON of gh pr list --json: merge rate, time to merge, size, reviews per pull request and the busiest authors.",
    "គណនាមេត្រិក pull request ពី JSON នៃ gh pr list --json៖ អត្រា merge ពេលវេលា merge ទំហំ review ក្នុងមួយ pull request និងអ្នកនិពន្ធមមាញឹកបំផុត។",
  ],
  limPlus: [
    "Input command: gh pr list --state all --limit 500 --json number,author,createdAt,mergedAt,closedAt,additions,deletions,reviews",
    "ពាក្យបញ្ជាសម្រាប់ធាតុចូល៖ gh pr list --state all --limit 500 --json number,author,createdAt,mergedAt,closedAt,additions,deletions,reviews",
  ],
  opts: [inp("JSON array from gh pr list.", "JSON array ពី gh pr list។")],
  s: [
    { input: SAMPLE_PR_JSON },
    {
      input: JSON.stringify([
        {
          number: 9,
          author: { login: "x" },
          createdAt: "2026-01-01T00:00:00Z",
          mergedAt: "2026-01-01T06:00:00Z",
          additions: 3,
          deletions: 1,
          reviews: [],
        },
      ]),
    },
  ],
  refs: ["github-pull-requests", "github-docs"],
  run: (_o, text) => out(reviewMetrics(text, "pr"), "pull-request-metrics.txt"),
});
const mrMetrics = mk({
  kind: "calc",
  kh: "ឧបករណ៍គណនាមេត្រិក Merge Request",
  sensitive: true,
  ov: [
    "Calculates merge request metrics from the GitLab API JSON: merge rate, time to merge, size in changed files and the busiest authors.",
    "គណនាមេត្រិក merge request ពី JSON របស់ GitLab API៖ អត្រា merge ពេលវេលា merge ទំហំជាឯកសារដែលបានផ្លាស់ប្តូរ និងអ្នកនិពន្ធមមាញឹកបំផុត។",
  ],
  limPlus: [
    "Input: the JSON of GET /projects/:id/merge_requests?state=all&per_page=100 (save it with curl and your token; the token never goes into this tool)",
    "ធាតុចូល៖ JSON នៃ GET /projects/:id/merge_requests?state=all&per_page=100 (រក្សាទុកដោយ curl និង token របស់អ្នក token មិនចូលក្នុងឧបករណ៍នេះទេ)",
  ],
  opts: [inp("JSON array of merge requests.", "JSON array នៃ merge request។")],
  s: [
    { input: SAMPLE_MR_JSON },
    {
      input: JSON.stringify([
        {
          iid: 5,
          state: "merged",
          author: { username: "x" },
          created_at: "2026-01-01T00:00:00Z",
          merged_at: "2026-01-02T00:00:00Z",
          changes_count: "7",
        },
      ]),
    },
  ],
  refs: ["gitlab-merge-requests", "gitlab-docs"],
  run: (_o, text) => out(reviewMetrics(text, "mr"), "merge-request-metrics.txt"),
});

import { statisticsExportTools } from "./statistics-export";

export const statisticsMoreTools: Record<string, GitTool> = {
  "git-file-change-frequency-analyzer": fileFreq,
  "git-code-churn-analyzer": churn,
  "git-lines-added-calculator": linesTool("added"),
  "git-lines-deleted-calculator": linesTool("deleted"),
  "git-file-ownership-analyzer": ownership,
  "git-blame-output-viewer": blameViewer,
  "git-blame-statistics-analyzer": blameStats,
  "git-repository-growth-analyzer": growth,
  "git-large-file-analyzer": largeFiles,
  "git-branch-activity-analyzer": branchActivity,
  "git-release-frequency-analyzer": releaseFreq,
  "git-lead-time-calculator": leadTime,
  "git-pull-request-metrics-calculator": prMetrics,
  "git-merge-request-metrics-calculator": mrMetrics,
  ...statisticsExportTools,
};
