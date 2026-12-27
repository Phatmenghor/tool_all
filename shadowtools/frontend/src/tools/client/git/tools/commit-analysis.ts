/* Git Commit Tools part 3 (agent A): analysis of pasted git log output. */
import { bo, fail, inp, json, line, mk, need, nu, out, se, table, tx, type GitTool } from "../core/git-common";
import { validateConventional } from "../core/conventional";
import { parseGitDate, LOG_COMMAND } from "../core/git-log";
import { SAMPLE_LOG, SAMPLE_ONELINE } from "../core/a-samples";
import {
  WEEKDAYS,
  authorKey,
  bar,
  blocks,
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
  percentile,
  sortedDesc,
  sum,
} from "../core/a-kit";

const R = ["git-commit", "git-log", "git-cli"];
const lim = (cmd: string): [string, string] => [`Input command: ${cmd}`, `ពាក្យបញ្ជាសម្រាប់ធាតុចូល៖ ${cmd}`];

const LOGIN = [{ input: SAMPLE_LOG }, { input: SAMPLE_ONELINE }] as const;
const logOpt = inp("git log output (see the limits for the command).", "លទ្ធផល git log (មើលដែនកំណត់សម្រាប់ពាក្យបញ្ជា)។");

const statistics = mk({
  kind: "parse",
  kh: "ឧបករណ៍វិភាគស្ថិតិ Git Commit",
  sensitive: true,
  ov: [
    "Computes commit statistics from pasted git log output: counts, merges, authors, lines added and deleted, files per commit, subject length and the span in days.",
    "គណនាស្ថិតិ commit ពីលទ្ធផល git log ដែលបានបិទភ្ជាប់៖ ចំនួន merge អ្នកនិពន្ធ បន្ទាត់ដែលបានបន្ថែម និងលុប ឯកសារក្នុងមួយ commit ប្រវែងប្រធានបទ និងរយៈពេលជាថ្ងៃ។",
  ],
  limPlus: lim(LOG_COMMAND),
  opts: [logOpt],
  s: [LOGIN[0], LOGIN[1]],
  refs: R,
  run: (_o, text) => {
    const cs = getLog(text).commits;
    const dated = cs.filter((c) => c.date).sort((a, b) => a.date!.ms - b.date!.ms);
    const span = dated.length > 1 ? (dated[dated.length - 1].date!.ms - dated[0].date!.ms) / 86400000 : 0;
    const subj = cs.map((c) => c.subject.length);
    return out(
      [
        `Commits          : ${cs.length}  (merges ${cs.filter((c) => c.merge).length})`,
        `Authors          : ${new Set(cs.map(authorKey)).size}`,
        `Lines added      : ${sum(cs.map((c) => c.added))}`,
        `Lines deleted    : ${sum(cs.map((c) => c.deleted))}`,
        `Files per commit : ${fixed(mean(cs.map((c) => c.fileCount)))} average, ${percentile(
          cs.map((c) => c.fileCount),
          0.9,
        )} at the 90th percentile`,
        `Subject length   : ${fixed(mean(subj))} average, ${Math.max(...subj)} longest`,
        `Period           : ${dated.length ? `${dayKey(dated[0].date!)} to ${dayKey(dated[dated.length - 1].date!)} (${fixed(span)} days)` : "no dates in this format"}`,
        dated.length > 1 ? `Commits per day  : ${fixed(dated.length / Math.max(1, span))}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
      "commit-statistics.txt",
    );
  },
});

const historyViewer = mk({
  kind: "parse",
  kh: "ឧបករណ៍មើលប្រវត្តិ Git Commit",
  sensitive: true,
  ov: [
    "Shows a readable history of pasted git log output: date, short hash, author, subject and lines changed, with filters for author, text and a limit.",
    "បង្ហាញប្រវត្តិដែលអាចអានបាននៃលទ្ធផល git log ដែលបានបិទភ្ជាប់៖ កាលបរិច្ឆេទ hash ខ្លី អ្នកនិពន្ធ ប្រធានបទ និងបន្ទាត់ដែលបានផ្លាស់ប្តូរ ជាមួយតម្រងអ្នកនិពន្ធ អត្ថបទ និងដែនកំណត់។",
  ],
  limPlus: lim(LOG_COMMAND),
  opts: [
    logOpt,
    tx("author", "", "Only this author (part of the name or email).", "តែអ្នកនិពន្ធនេះ (ផ្នែកនៃឈ្មោះ ឬអ៊ីមែល)។"),
    tx("text", "", "Only subjects containing this text.", "តែប្រធានបទដែលមានអត្ថបទនេះ។"),
    nu("limit", 50, 1, 5000, "Maximum rows.", "ចំនួនជួរអតិបរមា។"),
  ],
  s: [{ input: SAMPLE_LOG }, { input: SAMPLE_LOG, author: "ada", limit: 3 }],
  refs: R,
  run: (o, text) => {
    const a = line(o, "author").toLowerCase();
    const q = line(o, "text").toLowerCase();
    const rows = getLog(text)
      .commits.filter((c) => (!a || authorKey(c).toLowerCase().includes(a)) && (!q || c.subject.toLowerCase().includes(q)))
      .slice(0, o.int("limit", 50, 1, 5000));
    return out(
      table(
        ["date", "hash", "author", "+/-", "subject"],
        rows.map((c) => [
          c.date ? dayKey(c.date) : c.dateRaw,
          c.hash.slice(0, 7),
          c.author,
          `+${c.added}/-${c.deleted}`,
          c.subject.slice(0, 60),
        ]),
      ),
      "commit-history.txt",
    );
  },
});

const comparison = mk({
  kind: "parse",
  kh: "ឧបករណ៍ប្រៀបធៀប Git Commit",
  sensitive: true,
  ov: [
    "Compares two commit lists (for example two branches): commits only on one side, found by subject and hash, and the authors and lines each side adds. Cherry-picked commits keep their subject but get a new hash.",
    "ប្រៀបធៀបបញ្ជី commit ពីរ (ឧទាហរណ៍ branch ពីរ)៖ commit តែម្ខាង រកឃើញតាមប្រធានបទ និង hash និងអ្នកនិពន្ធ និងបន្ទាត់ដែលភាគីនីមួយៗបន្ថែម។ commit ដែល cherry-pick រក្សាប្រធានបទ ប៉ុន្តែទទួល hash ថ្មី។",
  ],
  limPlus: lim("git log --oneline main  (then ---, then the other branch)"),
  opts: [inp("Two git log outputs separated by a line with only ---.", "លទ្ធផល git log ពីរបំបែកដោយបន្ទាត់ដែលមានតែ ---។")],
  s: [
    { input: `${SAMPLE_ONELINE}\n---\n${SAMPLE_ONELINE.split("\n").slice(0, 5).join("\n")}\n1234567 feat: extra work` },
    { input: "aaa1111 one\nbbb2222 two\n---\nccc3333 two\nddd4444 three" },
  ],
  refs: R,
  run: (_o, text) => {
    const [a, b] = blocks(need(text)).map((x) => getLog(x).commits);
    const subjects = (l: typeof a) => new Set(l.map((c) => c.subject));
    const hashes = (l: typeof a) => new Set(l.map((c) => c.hash));
    const onlyA = a.filter((c) => !hashes(b).has(c.hash) && !subjects(b).has(c.subject));
    const onlyB = b.filter((c) => !hashes(a).has(c.hash) && !subjects(a).has(c.subject));
    const same = a.filter((c) => hashes(b).has(c.hash)).length;
    const picked = a.filter((c) => !hashes(b).has(c.hash) && subjects(b).has(c.subject)).length;
    const list = (l: typeof a) =>
      l
        .slice(0, 30)
        .map((c) => `  ${c.hash.slice(0, 7)} ${c.subject}`)
        .join("\n") || "  -";
    return out(
      [
        `List 1: ${a.length} commits, list 2: ${b.length} commits`,
        `Same hash: ${same}   same subject but different hash (cherry-picked or rebased): ${picked}`,
        `Only in list 1 (${onlyA.length}):`,
        list(onlyA),
        `Only in list 2 (${onlyB.length}):`,
        list(onlyB),
      ].join("\n"),
      "commit-compare.txt",
    );
  },
});

const range = mk({
  kind: "parse",
  kh: "ឧបករណ៍វិភាគជួរ Git Commit",
  sensitive: true,
  ov: [
    "Analyses a range of commits (git log base..head): size, authors, types of change by Conventional Commit type, biggest commits and the busiest paths, so you can judge a pull request or release.",
    "វិភាគជួរ commit (git log base..head)៖ ទំហំ អ្នកនិពន្ធ ប្រភេទការផ្លាស់ប្តូរតាមប្រភេទ Conventional Commit commit ធំបំផុត និងផ្លូវមមាញឹកបំផុត ដើម្បីអ្នកវិនិច្ឆ័យ pull request ឬការចេញផ្សាយ។",
  ],
  limPlus: lim(LOG_COMMAND),
  opts: [logOpt, nu("top", 5, 1, 50, "How many biggest commits to list.", "ចំនួន commit ធំបំផុតដែលត្រូវរាយ។")],
  s: [{ input: SAMPLE_LOG }, { input: SAMPLE_LOG, top: 2 }],
  refs: [...R, "git-revisions"],
  run: (o, text) => {
    const cs = getLog(text).commits;
    const types = groupCount(cs, (c) => /^(\w+)(\([^)]*\))?!?:/.exec(c.subject)?.[1] ?? "other");
    const dirs = groupCount(
      cs.flatMap((c) => c.files),
      (f) => (f.path.includes("/") ? f.path.split("/")[0] : "(root)"),
    );
    const big = [...cs].sort((a, b) => b.added + b.deleted - (a.added + a.deleted)).slice(0, o.int("top", 5));
    return out(
      [
        `${cs.length} commits by ${new Set(cs.map(authorKey)).size} authors, +${sum(cs.map((c) => c.added))} -${sum(cs.map((c) => c.deleted))} lines`,
        "",
        "By type:",
        ...sortedDesc(types).map(([k, v]) => `  ${k.padEnd(10)} ${String(v).padStart(3)} ${bar(v, cs.length, 20)}`),
        "",
        "Busiest top-level paths:",
        ...sortedDesc(dirs)
          .slice(0, 8)
          .map(([k, v]) => `  ${k.padEnd(14)} ${v}`),
        "",
        "Biggest commits:",
        ...big.map((c) => `  ${c.hash.slice(0, 7)} +${c.added}/-${c.deleted} ${c.subject.slice(0, 60)}`),
      ].join("\n"),
      "commit-range.txt",
    );
  },
});

const contribution = mk({
  kind: "parse",
  kh: "ឧបករណ៍វិភាគការរួមចំណែករបស់ Git Commit",
  sensitive: true,
  ov: [
    "Shows each author's contribution from pasted git log output: commits, share, lines added and deleted, files touched and first and last commit date.",
    "បង្ហាញការរួមចំណែករបស់អ្នកនិពន្ធម្នាក់ៗពីលទ្ធផល git log ដែលបានបិទភ្ជាប់៖ commit ចំណែក បន្ទាត់ដែលបានបន្ថែម និងលុប ឯកសារដែលប៉ះពាល់ និងកាលបរិច្ឆេទ commit ដំបូង និងចុងក្រោយ។",
  ],
  limPlus: lim(LOG_COMMAND),
  opts: [logOpt],
  s: [{ input: SAMPLE_LOG }, { input: SAMPLE_LOG.split("\n\n").slice(0, 2).join("\n\n") }],
  refs: R,
  run: (_o, text) => {
    const cs = getLog(text).commits;
    const by = new Map<string, typeof cs>();
    for (const c of cs) by.set(authorKey(c), [...(by.get(authorKey(c)) ?? []), c]);
    const rows = [...by]
      .sort((a, b) => b[1].length - a[1].length)
      .map(([k, l]) => {
        const ds = l.filter((c) => c.date).map((c) => c.date!.ms);
        return [
          k,
          l.length,
          `${((l.length / cs.length) * 100).toFixed(0)}%`,
          `+${sum(l.map((c) => c.added))}`,
          `-${sum(l.map((c) => c.deleted))}`,
          new Set(l.flatMap((c) => c.files.map((f) => f.path))).size,
          ds.length
            ? `${dayKey(parseGitDate(`${Math.floor(Math.min(...ds) / 1000)} +0000`)!)} .. ${dayKey(parseGitDate(`${Math.floor(Math.max(...ds) / 1000)} +0000`)!)}`
            : "-",
        ];
      });
    return out(table(["author", "commits", "share", "added", "deleted", "files", "active (UTC)"], rows), "commit-contribution.txt");
  },
});

const frequency = mk({
  kind: "parse",
  kh: "ឧបករណ៍វិភាគភាពញឹកញាប់នៃ Git Commit",
  sensitive: true,
  ov: [
    "Counts commits per day, ISO week or month from pasted git log output, with bars, the busiest period and the average gap between commits.",
    "រាប់ commit ក្នុងមួយថ្ងៃ សប្តាហ៍ ISO ឬខែ ពីលទ្ធផល git log ដែលបានបិទភ្ជាប់ ជាមួយរបារ រយៈពេលមមាញឹកបំផុត និងគម្លាតជាមធ្យមរវាង commit។",
  ],
  limPlus: lim(LOG_COMMAND),
  opts: [logOpt, se("by", ["day", "month"], "month", "Group by.", "ដាក់ជាក្រុមតាម។")],
  s: [{ input: SAMPLE_LOG }, { input: SAMPLE_LOG, by: "day" }],
  refs: R,
  run: (o, text) => {
    const cs = needDates(getLog(text).commits);
    const m = groupCount(cs, (c) => (o.str("by", "month") === "day" ? dayKey(c.date) : monthKey(c.date)));
    const keys = [...m.keys()].sort();
    const max = Math.max(...m.values());
    const sorted = cs.map((c) => c.date.ms).sort((a, b) => a - b);
    const gaps = sorted.slice(1).map((x, i) => x - sorted[i]);
    return out(
      [
        ...keys.map((k) => `${k}  ${String(m.get(k)).padStart(3)} ${bar(m.get(k)!, max, 30)}`),
        "",
        `Busiest: ${sortedDesc(m)[0][0]} (${sortedDesc(m)[0][1]})`,
        gaps.length ? `Gap between commits: ${duration(mean(gaps))} average, ${duration(median(gaps))} median` : "",
      ]
        .filter(Boolean)
        .join("\n"),
      "commit-frequency.txt",
    );
  },
});

const heatmap = mk({
  kind: "viz",
  kh: "ផែនទីកំដៅសកម្មភាព Git Commit",
  sensitive: true,
  ov: [
    "Draws a weekday by hour heat map of commit times in text (the author's local time), plus the quietest and busiest hours. Time zones are those written in the log.",
    "គូរផែនទីកំដៅថ្ងៃក្នុងសប្តាហ៍តាមម៉ោងនៃពេល commit ជាអក្សរ (ម៉ោងក្នុងតំបន់របស់អ្នកនិពន្ធ) បូកនឹងម៉ោងស្ងាត់ និងមមាញឹកបំផុត។ ល្វែងម៉ោងគឺដូចដែលសរសេរក្នុង log។",
  ],
  limPlus: lim(LOG_COMMAND),
  opts: [logOpt],
  s: [{ input: SAMPLE_LOG }, { input: SAMPLE_LOG.split("\n\n").slice(0, 4).join("\n\n") }],
  refs: R,
  run: (_o, text) => {
    const cs = needDates(getLog(text).commits);
    const grid = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
    for (const c of cs) grid[c.date.wday][c.date.h] += 1;
    const max = Math.max(...grid.flat());
    const hours = groupCount(cs, (c) => String(c.date.h).padStart(2, "0"));
    return out(
      [
        "     " + Array.from({ length: 24 }, (_, h) => String(h % 10)).join(""),
        ...[1, 2, 3, 4, 5, 6, 0].map((d) => `${WEEKDAYS[d]}  ${grid[d].map((n) => heatChar(n, max)).join("")}`),
        "     hours 0-23 (digit = hour mod 10); legend: ' ' none, '.' few ... '#' most",
        "",
        `Busiest hour: ${sortedDesc(hours)[0][0]}:00 (${sortedDesc(hours)[0][1]} commits)`,
      ].join("\n"),
      "commit-heatmap.txt",
    );
  },
});

const quality = mk({
  kind: "parse",
  kh: "ឧបករណ៍ពិនិត្យគុណភាព Git Commit",
  sensitive: true,
  ov: [
    "Scores the commit messages of a log: subject length, imperative mood, Conventional Commit format, vague subjects and very large commits, with an overall grade and the worst offenders.",
    "ដាក់ពិន្ទុសារ commit នៃ log៖ ប្រវែងប្រធានបទ ទម្រង់បញ្ជា ទម្រង់ Conventional Commit ប្រធានបទមិនច្បាស់ និង commit ធំណាស់ ជាមួយចំណាត់ថ្នាក់សរុប និងអ្នកអាក្រក់បំផុត។",
  ],
  limPlus: lim(LOG_COMMAND),
  opts: [logOpt],
  s: [{ input: SAMPLE_LOG }, { input: "aaa1111 wip\nbbb2222 Fixed stuff.\nccc3333 feat: add export" }],
  refs: R,
  run: (_o, text) => {
    const cs = getLog(text).commits.filter((c) => !c.merge);
    const rows = cs.map((c) => {
      const p: string[] = [];
      if (c.subject.length > 72) p.push("long subject");
      if (c.subject.length < 10) p.push("too short");
      if (/^(added|fixed|updated|removed|changed)\b/i.test(c.subject)) p.push("past tense");
      if (/^(wip|stuff|misc|tmp|update|fix)\.?$/i.test(c.subject)) p.push("vague");
      if (/[.]$/.test(c.subject)) p.push("trailing period");
      if (c.added + c.deleted > 1000) p.push("very large commit");
      if (validateConventional(c.subject).length) p.push("not conventional");
      return {
        c,
        p,
        score: Math.max(0, 100 - p.filter((x) => x !== "not conventional").length * 25 - (p.includes("not conventional") ? 5 : 0)),
      };
    });
    const avg = mean(rows.map((r) => r.score));
    return out(
      [
        `Commits scored: ${rows.length}   average score: ${fixed(avg)} / 100   grade: ${avg >= 90 ? "A" : avg >= 75 ? "B" : avg >= 60 ? "C" : "D"}`,
        `Conventional Commits: ${rows.filter((r) => !r.p.includes("not conventional")).length} of ${rows.length}`,
        "",
        "Lowest scores:",
        ...rows
          .sort((a, b) => a.score - b.score)
          .slice(0, 8)
          .map((r) => `  ${String(r.score).padStart(3)}  ${r.c.hash.slice(0, 7)} ${r.c.subject.slice(0, 50)}  [${r.p.join(", ") || "ok"}]`),
      ].join("\n"),
      "commit-quality.txt",
    );
  },
});

const commitlint = mk({
  kind: "gen",
  kh: "ឧបករណ៍បង្កើតការកំណត់ Commitlint",
  ov: [
    "Generates a commitlint configuration (commitlint.config.js or JSON) with allowed types, scope rules, header length and the husky or plain Git hook that runs it.",
    "បង្កើតការកំណត់ commitlint (commitlint.config.js ឬ JSON) ជាមួយប្រភេទដែលអនុញ្ញាត ច្បាប់ scope ប្រវែង header និង husky ឬ Git hook ធម្មតាដែលដំណើរការវា។",
  ],
  opts: [
    tx(
      "types",
      "feat,fix,docs,style,refactor,perf,test,build,ci,chore,revert",
      "Allowed types, comma separated.",
      "ប្រភេទដែលអនុញ្ញាត បំបែកដោយក្បៀស។",
    ),
    nu("maxHeader", 72, 20, 200, "Maximum header length.", "ប្រវែង header អតិបរមា។"),
    bo("scopeRequired", false, "Require a scope.", "ទាមទារ scope។"),
    se("format", ["js", "json"], "js", "Configuration file format.", "ទ្រង់ទ្រាយឯកសារកំណត់។"),
  ],
  s: [{ types: "feat,fix,docs" }, { types: "feat,fix", maxHeader: 100, scopeRequired: true, format: "json" }],
  refs: ["conventional-commits", "git-commit"],
  run: (o) => {
    const types = line(o, "types", "feat,fix", true)
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);
    if (types.some((x) => !/^[a-z][a-z0-9-]*$/.test(x))) fail("aBadValue", { name: "types" });
    const rules = {
      "type-enum": [2, "always", types],
      "header-max-length": [2, "always", o.int("maxHeader", 72, 20, 200)],
      "scope-empty": [o.bool("scopeRequired") ? 2 : 0, "never"],
      "subject-case": [2, "never", ["sentence-case", "start-case", "pascal-case", "upper-case"]],
      "subject-full-stop": [2, "never", "."],
    };
    const cfg =
      o.str("format", "js") === "json"
        ? json({ extends: ["@commitlint/config-conventional"], rules })
        : `module.exports = ${json({ extends: ["@commitlint/config-conventional"], rules })};`;
    return out(
      [
        `# ${o.str("format", "js") === "json" ? ".commitlintrc.json" : "commitlint.config.js"}`,
        cfg,
        "",
        "# Install and run (npm)",
        "npm install --save-dev @commitlint/cli @commitlint/config-conventional",
        'echo "feat: test" | npx commitlint',
        "",
        "# Plain Git hook: .git/hooks/commit-msg (chmod +x)",
        "#!/usr/bin/env sh",
        'npx --no -- commitlint --edit "$1"',
        "",
        "# With husky 9: npx husky init, then put the same command in .husky/commit-msg",
      ].join("\n"),
      "commitlint.txt",
    );
  },
});

export const commitAnalysisTools: Record<string, GitTool> = {
  "git-commit-statistics-analyzer": statistics,
  "git-commit-history-viewer": historyViewer,
  "git-commit-comparison": comparison,
  "git-commit-range-analyzer": range,
  "git-commit-contribution-analyzer": contribution,
  "git-commit-frequency-analyzer": frequency,
  "git-commit-activity-heatmap": heatmap,
  "git-commit-quality-checker": quality,
  "git-commitlint-configuration-generator": commitlint,
};
