import { gitLabel } from "../core/kh-table";
import { isKhPage } from "../core/spec";
/* Git Tools module merge, part 2 (agent B): resolution, statistics, merge-base, history analysis, recovery and reference tools. */
import { Graph, parseGraphLog } from "../core/b-graph";
import { parseConflicts, resolveConflicts, stripMarkers, type Choice } from "../core/b-conflict";
import { wordDiff } from "../core/b-diffalg";
import { DEMO_CONFLICT, DEMO_DIVERGED, SAMPLE_CONFLICT, SAMPLE_CONFLICT_DIFF3, SAMPLE_GRAPH_LOG } from "../core/b-samples";
import { GitError, short } from "../core/b-sim";
import { merge } from "../core/b-sim-merge";
import { Sim } from "../core/b-sim-cmd";
import { logLines } from "../core/b-sim-render";
import {
  bo,
  clean,
  destructive,
  fail,
  G,
  inp,
  mk,
  need,
  note,
  nu,
  out,
  pad,
  refOpt,
  revOpt,
  section,
  se,
  table,
  ta,
  tx,
  type GitTool,
  S,
} from "../core/b-kit";

const SHELL = se("shell", ["bash", "powershell", "cmd"], "bash", "Shell the commands are quoted for.", "សែលដែលពាក្យបញ្ជាត្រូវដាក់សញ្ញាសម្រង់។");
const IN_FILE = inp(
  "Paste a file that contains <<<<<<< ======= >>>>>>> conflict markers.",
  "បិទភ្ជាប់ឯកសារដែលមានសញ្ញា conflict <<<<<<< ======= >>>>>>>។",
);
const P = { kind: "parse" as const, input: true, sensitive: true };
const G_ = { kind: "gen" as const };

/** Splits `=== path ===` sections; text without any section header becomes one file. */
function filesOf(text: string): [string, string][] {
  const out_: [string, string][] = [];
  let cur: string | null = null;
  let buf: string[] = [];
  const flush = () => {
    if (cur !== null) out_.push([cur, buf.join("\n")]);
  };
  for (const l of clean(text).split(/\r?\n/)) {
    const m = /^={3,}\s*(.+?)\s*={3,}\s*$/.exec(l);
    if (m) {
      flush();
      cur = m[1];
      buf = [];
    } else if (cur !== null) buf.push(l);
    else buf.push(l);
    if (cur === null && buf.length === 1 && out_.length === 0) cur = null;
  }
  if (cur === null) return [["(input)", buf.join("\n")]];
  flush();
  return out_;
}

export const mergeMore: Record<string, GitTool> = {
  "git-merge-conflict-marker-cleaner": mk({
    ...P,
    refs: ["git-merge"],
    kh: "កម្មវិធីសម្អាតសញ្ញាជម្លោះ Git Merge",
    ov: [
      "Removes only the marker lines (<<<<<<<, =======, >>>>>>>, |||||||) and keeps the content of both sides, then tells you what must be edited by hand.",
      "លុបតែបន្ទាត់សញ្ញា (<<<<<<<, =======, >>>>>>>, |||||||) ហើយរក្សាខ្លឹមសារទាំងពីរផ្នែក រួចប្រាប់ថាអ្វីត្រូវកែដោយដៃ។",
    ],
    opts: [IN_FILE, bo("keepBase", false, "Keep the base section of diff3 style conflicts too.", "រក្សាផ្នែកមូលដ្ឋានរបស់ជម្លោះបែប diff3 ផងដែរ។")],
    s: [{ input: SAMPLE_CONFLICT }, { input: SAMPLE_CONFLICT_DIFF3, keepBase: true }],
    run: (o, text) => {
      const t = need(text);
      const n = parseConflicts(t).conflicts.length;
      const res = stripMarkers(t, o.bool("keepBase"));
      return out(res, "cleaned.txt", { conflictsCleaned: n });
    },
  }),

  "git-merge-conflict-resolver": mk({
    ...P,
    refs: ["git-merge", "git-mergetool", "git-rerere"],
    kh: "កម្មវិធីដោះស្រាយជម្លោះ Git Merge",
    ov: [
      "Resolves conflict blocks in a pasted file by taking ours, theirs, both, the base or a union, for all blocks or per block (1=ours,2=theirs).",
      "ដោះស្រាយប្លុកជម្លោះក្នុងឯកសារដែលបានបិទភ្ជាប់ ដោយយក ours, theirs, ទាំងពីរ មូលដ្ឋាន ឬ union សម្រាប់ប្លុកទាំងអស់ ឬម្តងមួយប្លុក (1=ours,2=theirs)។",
    ],
    limPlus: [
      "It only picks between the existing sides: it cannot write a new merged line for you. Always review the result and run your tests.",
      "វាជ្រើសរើសរវាងផ្នែកដែលមានស្រាប់ប៉ុណ្ណោះ មិនអាចសរសេរបន្ទាត់ថ្មីជំនួសអ្នកទេ។ ពិនិត្យលទ្ធផល និងរត់តេស្តជានិច្ច។",
    ],
    opts: [
      IN_FILE,
      se(
        "choice",
        ["ours", "theirs", "both", "both-reverse", "base", "union"],
        "ours",
        "Default resolution for every block.",
        "ដំណោះស្រាយលំនាំដើមសម្រាប់ប្លុកទាំងអស់។",
      ),
      tx(
        "perBlock",
        "",
        "Per block choices such as 1=theirs,3=both. Blocks not listed use the default.",
        "ជម្រើសតាមប្លុក ដូចជា 1=theirs,3=both។ ប្លុកដែលមិនបានរាយប្រើលំនាំដើម។",
      ),
      bo(
        "onlyListed",
        false,
        "Resolve only the listed blocks and keep the markers of the others.",
        "ដោះស្រាយតែប្លុកដែលបានរាយ ហើយរក្សាសញ្ញារបស់ប្លុកផ្សេង។",
      ),
    ],
    s: [
      { input: SAMPLE_CONFLICT, choice: "theirs" },
      { input: `${SAMPLE_CONFLICT}x\n${SAMPLE_CONFLICT}`, choice: "ours", perBlock: "2=both" },
    ],
    run: (o, text) => {
      const per = new Map<number, Choice>();
      for (const part of S(o, "perBlock", "")
        .split(/[,\s]+/)
        .filter(Boolean)) {
        const m = /^(\d+)=(ours|theirs|both|both-reverse|base|union)$/.exec(part);
        if (!m) fail("bParse", { what: "perBlock", detail: `"${part}" is not N=ours|theirs|both|both-reverse|base|union` });
        else per.set(Number(m[1]), m[2] as Choice);
      }
      const r = resolveConflicts(
        need(text),
        o.choice("choice", ["ours", "theirs", "both", "both-reverse", "base", "union"], "ours"),
        per,
        o.bool("onlyListed"),
      );
      return out(r.text, "resolved.txt", { resolved: r.resolved, stillConflicted: r.left });
    },
  }),

  "git-merge-conflict-comparison": mk({
    ...P,
    refs: ["git-merge"],
    kh: "កម្មវិធីប្រៀបធៀបជម្លោះ Git Merge",
    ov: [
      "Compares the two sides of each conflict: word level differences, whitespace-only differences and whether taking both sides is likely safe.",
      "ប្រៀបធៀបផ្នែកទាំងពីរនៃជម្លោះនីមួយៗ៖ ភាពខុសគ្នាកម្រិតពាក្យ ភាពខុសគ្នាតែដកឃ្លា និងថាតើការយកទាំងពីរមានសុវត្ថិភាពឬអត់។",
    ],
    opts: [IN_FILE],
    s: [
      { input: SAMPLE_CONFLICT },
      { input: "<<<<<<< HEAD\nfoo(a, b)\n=======\nfoo(a,b)\n>>>>>>> x\n<<<<<<< HEAD\nimport a\n=======\nimport a\nimport b\n>>>>>>> x\n" },
    ],
    run: (_o, text) => {
      const p = parseConflicts(need(text));
      const lines: string[] = [];
      for (const c of p.conflicts) {
        const o_ = c.ours.join("\n");
        const t_ = c.theirs.join("\n");
        const kind =
          o_ === t_
            ? "identical (no real conflict)"
            : o_.replace(/\s+/g, "") === t_.replace(/\s+/g, "")
              ? "whitespace-only difference"
              : c.theirs.join("\n").startsWith(o_) && c.ours.length < c.theirs.length
                ? "theirs extends ours (taking theirs keeps both)"
                : c.ours.join("\n").startsWith(t_) && c.theirs.length < c.ours.length
                  ? "ours extends theirs (taking ours keeps both)"
                  : "real difference";
        lines.push(`Conflict ${c.index} (lines ${c.start}-${c.end}): ${kind}`);
        const n = Math.min(c.ours.length, c.theirs.length);
        for (let i = 0; i < n; i += 1) if (c.ours[i] !== c.theirs[i]) lines.push(`  ${wordDiff(c.ours[i], c.theirs[i])}`);
        if (c.ours.length > n) lines.push(...c.ours.slice(n).map((l) => `  only ours:   ${l}`));
        if (c.theirs.length > n) lines.push(...c.theirs.slice(n).map((l) => `  only theirs: ${l}`));
      }
      return out(lines.length ? lines.join("\n") : "No conflicts to compare.", "conflict-comparison.txt", {
        conflicts: p.conflicts.length,
      });
    },
  }),

  "git-merge-conflict-statistics": mk({
    ...P,
    refs: ["git-merge"],
    kh: "ស្ថិតិជម្លោះ Git Merge",
    ov: [
      "Counts conflicts per file (sections starting with === path ===, or one pasted file): blocks, lines on each side, the biggest block and the share of the file in conflict.",
      "រាប់ជម្លោះក្នុងមួយឯកសារ (ផ្នែកចាប់ផ្តើមដោយ === path === ឬឯកសារមួយដែលបិទភ្ជាប់)៖ ប្លុក បន្ទាត់ក្នុងផ្នែកនីមួយៗ ប្លុកធំបំផុត និងចំណែកនៃឯកសារដែលមានជម្លោះ។",
    ],
    opts: [inp("One file, or several files each after a line === path ===.", "ឯកសារមួយ ឬច្រើនឯកសារ មួយៗបន្ទាប់ពីបន្ទាត់ === path ===។")],
    s: [{ input: `=== a.js ===\n${SAMPLE_CONFLICT}=== b.js ===\nok\n` }, { input: SAMPLE_CONFLICT_DIFF3 }],
    run: (_o, text) => {
      const rows: (string | number)[][] = [];
      let total = 0;
      for (const [name, body] of filesOf(need(text))) {
        const p = parseConflicts(body);
        const oursN = p.conflicts.reduce((n, c) => n + c.ours.length, 0);
        const theirsN = p.conflicts.reduce((n, c) => n + c.theirs.length, 0);
        const big = Math.max(0, ...p.conflicts.map((c) => c.end - c.start + 1));
        const inConf = p.conflicts.reduce((n, c) => n + (c.end - c.start + 1), 0);
        total += p.conflicts.length;
        rows.push([name, p.lines, p.conflicts.length, oursN, theirsN, big, p.lines ? `${Math.round((inConf / p.lines) * 100)}%` : "0%"]);
      }
      return out(
        `${table(["File", "Lines", "Conflicts", "Ours lines", "Theirs lines", "Biggest block", "In conflict"], rows)}\n\nTotal conflicts: ${total}`,
        "conflict-stats.txt",
        { conflicts: total, files: rows.length },
      );
    },
  }),

  "git-merge-base-calculator": mk({
    ...P,
    sensitive: false,
    refs: ["git-log", "git-merge"],
    kh: "កម្មវិធីគណនា Git Merge Base",
    ov: [
      'From a pasted commit list (git log --format="%h|%p|%D|%s") finds the merge base of two commits, the commits only on each side and the fork point.',
      'ពីបញ្ជី commit ដែលបានបិទភ្ជាប់ (git log --format="%h|%p|%D|%s") រក merge base នៃ commit ពីរ commit ដែលមានតែក្នុងផ្នែកនីមួយៗ និងចំណុចចាប់ផ្តើមបំបែក។',
    ],
    opts: [
      inp(
        'Output of: git log --all --format="%h|%p|%D|%s"  (id|parents|refs|subject).',
        'លទ្ធផលនៃ៖ git log --all --format="%h|%p|%D|%s" (id|parents|refs|subject)។',
      ),
      tx(
        "a",
        "main",
        "First commit: an id, a prefix or a ref name that appears in the list.",
        "commit ទីមួយ៖ id បុព្វបទ ឬឈ្មោះ ref ដែលមានក្នុងបញ្ជី។",
      ),
      tx("b", "feature", "Second commit.", "commit ទីពីរ។"),
    ],
    s: [
      {
        input: SAMPLE_GRAPH_LOG.replace("m1 a2 b2 | (HEAD -> main)", "m1 a2 b2 | HEAD -> main").replace(
          "b2 a1 | (feature)",
          "b2 a1 | feature",
        ),
      },
      { input: "d4|c3|HEAD -> main|four\nc3|b2|tag: v1|three\nb2|a1||two\na1||feature|one\n", a: "main", b: "a1" },
    ],
    run: (o, text) => {
      const g = new Graph(parseGraphLog(text).nodes);
      const a = g.find(S(o, "a", "main"));
      const b = g.find(S(o, "b", "feature"));
      if (!a || !b)
        return fail("bParse", {
          what: "commit",
          detail: `"${S(o, "a", "main")}" or "${S(o, "b", "feature")}" is not in the pasted list (use ids or ref names shown in the %D column)`,
        });
      const bases = g.mergeBases(a.id, b.id);
      const onlyA = g.only(a.id, b.id);
      const onlyB = g.only(b.id, a.id);
      const lines = [
        `A: ${a.id} ${a.subject}`,
        `B: ${b.id} ${b.subject}`,
        "",
        ...(isKhPage()
          ? [
              bases.length
                ? `បុព្វបុរសរួមល្អបំផុត (git merge-base --all)៖ ${bases.join(", ")}`
                : "រកមិនឃើញបុព្វបុរសរួមក្នុងបញ្ជីនេះទេ។ ប្រវត្តិអាចមិនទាក់ទងគ្នា ឬបញ្ជីមិនពេញលេញ។",
              `ចំនួន commit ដែលមានតែក្នុង A៖ ${onlyA.length}`,
              `ចំនួន commit ដែលមានតែក្នុង B៖ ${onlyB.length}`,
              "",
              a.id === bases[0]
                ? "A ជាបុព្វបុរសរបស់ B។ អាចបញ្ចូល B ទៅ A ដោយ fast-forward។"
                : b.id === bases[0]
                  ? "B ជាបុព្វបុរសរបស់ A។ B បានបញ្ចូលទៅ A រួចហើយ។"
                  : "សាខាបានបែកគ្នា។ ត្រូវបញ្ចូលគ្នាតាមវិធីបីផ្លូវ។",
              "",
              `សាកល្បងឡើងវិញ៖ git merge-base --all ${a.id.slice(0, 7)} ${b.id.slice(0, 7)}`,
            ]
          : [
              bases.length
                ? `Merge base${bases.length > 1 ? "s" : ""} (git merge-base --all): ${bases.join(", ")}`
                : "No common ancestor in the pasted list (unrelated histories, or the list is cut short).",
              `Commits only in A (A is ahead of B by): ${onlyA.length}`,
              `Commits only in B (A is behind B by): ${onlyB.length}`,
              "",
              a.id === bases[0]
                ? "A is an ancestor of B: merging B into A is a fast-forward."
                : b.id === bases[0]
                  ? "B is an ancestor of A: B is already merged into A."
                  : "The branches have diverged: a real merge (three-way) is needed.",
              "",
              `Reproduce: git merge-base --all ${a.id.slice(0, 7)} ${b.id.slice(0, 7)}`,
            ]),
        `           git rev-list --left-right --count ${a.id.slice(0, 7)}...${b.id.slice(0, 7)}`,
      ];
      return out(lines.join("\n"), "merge-base.txt", { bases: bases.length, ahead: onlyA.length, behind: onlyB.length });
    },
  }),

  "git-merge-history-analyzer": mk({
    ...P,
    sensitive: false,
    refs: ["git-log", "git-merge"],
    kh: "កម្មវិធីវិភាគប្រវត្តិ Git Merge",
    ov: [
      "Analyses merge habits from a commit list: merge commits and their share, octopus merges, merges of the main branch into features, and pull request merges.",
      "វិភាគទម្លាប់បញ្ចូលពីបញ្ជី commit៖ merge commit និងចំណែករបស់វា octopus merge ការបញ្ចូល branch សំខាន់ចូលមុខងារ និងការបញ្ចូល pull request។",
    ],
    opts: [
      inp(
        'Output of: git log --format="%h|%p|%D|%s"  (id|parents|refs|subject).',
        'លទ្ធផលនៃ៖ git log --format="%h|%p|%D|%s" (id|parents|refs|subject)។',
      ),
    ],
    s: [
      { input: SAMPLE_GRAPH_LOG },
      {
        input:
          "e5|d4 x9|HEAD -> main|Merge pull request #12 from a/b\nd4|c3||Merge branch 'main' into feature\nx9|c3||feature work\nc3|b2 y8 z7||Merge branches 'a', 'b' into c\nb2|a1||two\ny8|a1||y\nz7|a1||z\na1|||one\n",
      },
    ],
    run: (_o, text) => {
      const { nodes } = parseGraphLog(text);
      const merges = nodes.filter((n) => n.parents.length > 1);
      const octo = merges.filter((n) => n.parents.length > 2);
      const pr = merges.filter((n) => /pull request|merge request|\(#\d+\)/i.test(n.subject));
      const reverse = merges.filter((n) =>
        /^Merge (branch|remote-tracking branch) '(main|master|develop|origin\/\w+)'( of \S+)? into /.test(n.subject),
      );
      const pct = nodes.length ? Math.round((merges.length / nodes.length) * 100) : 0;
      const lines = [
        `Commits: ${nodes.length}`,
        `Merge commits: ${merges.length} (${pct}%)`,
        `Octopus merges (3+ parents): ${octo.length}`,
        `Pull / merge request merges: ${pr.length}`,
        `Main merged into a feature branch: ${reverse.length}`,
        `Root commits: ${nodes.filter((n) => n.parents.length === 0).length}`,
        "",
      ];
      if (merges.length) lines.push("Merges", ...merges.map((m) => `  ${m.id.slice(0, 7)} (${m.parents.length} parents) ${m.subject}`), "");
      if (reverse.length > 0)
        lines.push(
          "Hint: merging the main branch into feature branches adds noise; rebase the feature branch or merge only when you need the changes.",
        );
      if (pct > 40)
        lines.push("Hint: more than 40% merge commits; consider squash or rebase merges for small changes if you want a straighter log.");
      if (merges.length === 0) lines.push("The history is linear: no merge commits in this list.");
      return out(lines.join("\n"), "merge-history.txt", { merges: merges.length });
    },
  }),

  "git-merge-abort-command-generator": mk({
    ...G_,
    refs: ["git-merge", "git-rebase", "git-cherry-pick"],
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Merge Abort",
    ov: [
      "Generates the right abort command for the operation that is stuck (merge, rebase, cherry-pick, revert, am) with the read-only checks and a fallback.",
      "បង្កើតពាក្យបញ្ជា abort ត្រឹមត្រូវសម្រាប់ប្រតិបត្តិការដែលជាប់គាំង (merge, rebase, cherry-pick, revert, am) ជាមួយការពិនិត្យអានតែប៉ុណ្ណោះ និងជម្រើសបម្រុង។",
    ],
    opts: [
      se(
        "operation",
        ["merge", "rebase", "cherry-pick", "revert", "am"],
        "merge",
        "What is in progress (git status says so).",
        "អ្វីដែលកំពុងដំណើរការ (git status ប្រាប់)។",
      ),
      bo(
        "confirm",
        false,
        "I understand: show the git reset --hard fallback (discards uncommitted work).",
        "ខ្ញុំយល់ហើយ៖ បង្ហាញជម្រើសបម្រុង git reset --hard (បោះបង់ការងារដែលមិនទាន់ commit)។",
      ),
      SHELL,
    ],
    s: [{ operation: "merge" }, { operation: "rebase", confirm: true, shell: "powershell" }],
    run: (o) => {
      const op = S(o, "operation", "merge");
      const marker: Record<string, string> = {
        merge: "MERGE_HEAD",
        rebase: "rebase-merge or rebase-apply",
        "cherry-pick": "CHERRY_PICK_HEAD",
        revert: "REVERT_HEAD",
        am: "rebase-apply",
      };
      const parts = [
        section(o, "1. Confirm what is in progress", [
          G(o, "status"),
          note(o, `git creates ${marker[op]} inside .git while a ${op} is running`),
        ]),
        section(o, "2. Abort", [G(o, op, "--abort")]),
        note(
          o,
          op === "merge"
            ? "merge --abort restores the state before the merge. Uncommitted changes that existed BEFORE the merge started may not be restored: stash first next time."
            : `${op} --abort returns to where you were before it started.`,
        ),
      ];
      if (op === "merge")
        parts.push(section(o, "If --abort is not available (merge was not started by git merge)", [G(o, "reset", "--merge")]));
      parts.push(
        destructive({
          warn: "reset --hard discards ALL uncommitted changes in tracked files, including your conflict resolutions.",
          recover: "committed work stays in git reflog; uncommitted changes cannot be recovered",
          preview: [G(o, "status", "--short"), G(o, "diff", "--stat")],
          backup: [G(o, "stash", "push", "--include-untracked", "-m", "before-abort")],
          command: [G(o, "reset", "--hard", "ORIG_HEAD")],
          confirm: o.bool("confirm"),
        }),
      );
      return out(parts.join("\n"), "abort.sh", {});
    },
  }),

  "git-merge-recovery-guide-generator": mk({
    ...G_,
    refs: ["git-merge", "git-revert", "git-reflog", "git-reset-demystified"],
    kh: "កម្មវិធីបង្កើតមគ្គុទ្ទេសក៍ស្តារ Git Merge",
    ov: [
      "Step by step recovery for a merge that went wrong: wrong branch, already pushed, bad conflict resolution, markers committed, lost changes.",
      "ការស្តារជាជំហានៗសម្រាប់ការបញ្ចូលដែលខុស៖ branch ខុស បាន push រួច ការដោះស្រាយជម្លោះមិនល្អ សញ្ញាត្រូវបាន commit បាត់ការផ្លាស់ប្តូរ។",
    ],
    opts: [
      se(
        "situation",
        ["not-pushed", "pushed", "bad-resolution", "markers-committed", "lost-changes"],
        "not-pushed",
        "What happened.",
        "អ្វីដែលបានកើតឡើង។",
      ),
      tx("merge", "HEAD", "The merge commit to undo (id or HEAD).", "merge commit ដែលត្រូវមិនធ្វើ (id ឬ HEAD)។"),
      bo("confirm", false, "I understand: show the destructive reset when it applies.", "ខ្ញុំយល់ហើយ៖ បង្ហាញ reset ដែលបំផ្លាញនៅពេលវាអនុវត្ត។"),
      SHELL,
    ],
    s: [{ situation: "not-pushed" }, { situation: "pushed", merge: "a1b2c3d" }],
    run: (o) => {
      const m = revOpt(o, "merge", "HEAD");
      const sit = S(o, "situation", "not-pushed");
      const parts: string[] = [];
      if (sit === "not-pushed")
        parts.push(
          section(o, "The merge exists only on your machine: move the branch back", [
            G(o, "log", "--oneline", "--graph", "-8"),
            G(o, "reflog", "-10"),
          ]),
          destructive({
            warn: `reset --hard ${m}^ moves the branch before the merge and discards uncommitted changes.`,
            recover: "git reflog still lists the merge commit for about 90 days: git reset --hard <that sha>",
            preview: [G(o, "show", "--stat", m), G(o, "status", "--short")],
            backup: [G(o, "branch", "backup/before-undo-merge")],
            command: [G(o, "reset", "--hard", `${m}^1`)],
            confirm: o.bool("confirm"),
          }),
        );
      else if (sit === "pushed")
        parts.push(
          section(o, "Already pushed: never rewrite shared history, add a revert commit instead", [
            G(o, "revert", "-m", "1", m),
            note(o, "-m 1 keeps the first parent (the branch you merged INTO)."),
            G(o, "push"),
          ]),
          note(
            o,
            "To merge the same branch again later, first revert the revert (git revert <revert-commit>), otherwise git thinks those changes are already in.",
          ),
        );
      else if (sit === "bad-resolution")
        parts.push(
          section(o, "Redo the merge resolution", [
            G(o, "checkout", "--conflict=merge", "--", "<file>"),
            note(o, "restores the conflict markers for that file; or redo the whole merge with:"),
            G(o, "reset", "--merge"),
            note(o, "after the merge commit exists, take one file back from either parent:"),
            G(o, "checkout", `${m}^1`, "--", "<file>"),
            G(o, "commit", "--amend", "--no-edit"),
          ]),
        );
      else if (sit === "markers-committed")
        parts.push(
          section(o, "Find leftover markers, fix them and amend or add a fix commit", [
            G(o, "grep", "-nE", "^(<<<<<<<|=======|>>>>>>>)"),
            note(o, "fix the files, then (not pushed) amend, or (pushed) add a new commit:"),
            G(o, "add", "-A"),
            G(o, "commit", "-m", "Remove leftover conflict markers"),
          ]),
        );
      else
        parts.push(
          section(o, "Changes seem to have vanished after the merge", [
            G(o, "diff", `${m}^1`, m, "--stat"),
            G(o, "diff", `${m}^2`, m, "--stat"),
            note(o, "compare each parent with the result; a file missing from one side shows up here"),
            G(o, "log", "--oneline", "--merge", "-- <file>"),
            G(o, "checkout", `${m}^2`, "--", "<file>"),
          ]),
        );
      return out(parts.join("\n"), "merge-recovery.sh", {});
    },
  }),

  "git-merge-preview-tool": mk({
    ...P,
    sensitive: false,
    refs: ["git-merge", "git-diff"],
    kh: "កម្មវិធីមើល Git Merge ជាមុន",
    ov: [
      "Runs a merge in the isolated in-memory simulator on a script you write and shows the outcome (fast-forward, merged, conflict), the conflicted files and the resulting history. Nothing touches a real repository.",
      "រត់ការបញ្ចូលក្នុងម៉ាស៊ីនក្លែងធ្វើដាច់ដោយឡែកក្នុងអង្គចងចាំលើស្គ្រីបដែលអ្នកសរសេរ ហើយបង្ហាញលទ្ធផល (fast-forward, merged, conflict) ឯកសារដែលមានជម្លោះ និងប្រវត្តិលទ្ធផល។ គ្មានអ្វីប៉ះ repository ពិតទេ។",
    ],
    limPlus: [
      "Simulator limits: text files only, no rename detection, one merge base. The real command to preview on your repository is git merge-tree --write-tree.",
      "ដែនកំណត់ម៉ាស៊ីនក្លែងធ្វើ៖ ឯកសារអត្ថបទប៉ុណ្ណោះ គ្មានការរកឃើញការប្តូរឈ្មោះ មូលដ្ឋានមួយ។ ពាក្យបញ្ជាពិតសម្រាប់មើលជាមុនគឺ git merge-tree --write-tree។",
    ],
    opts: [
      inp(
        "Simulator script (one command per line): write <path> <text>, git add ., git commit -m msg, git switch -c name, git switch name ...",
        "ស្គ្រីបម៉ាស៊ីនក្លែងធ្វើ (មួយបញ្ជាក្នុងមួយបន្ទាត់)៖ write <path> <text>, git add ., git commit -m msg, git switch -c name, git switch name ...",
      ),
      tx(
        "source",
        "feature",
        "Branch to merge into the current branch after the script ran.",
        "branch ដែលត្រូវបញ្ចូលក្នុង branch បច្ចុប្បន្នបន្ទាប់ពីស្គ្រីបរត់។",
      ),
      se("mode", ["ff", "no-ff", "ff-only"], "ff", "Fast-forward mode.", "របៀប fast-forward។"),
    ],
    s: [{ input: DEMO_DIVERGED }, { input: DEMO_CONFLICT, mode: "no-ff" }],
    run: (o, text) => {
      const sim = new Sim();
      const res = sim.runScript(need(text));
      const bad = res.find((r) => !r.ok);
      if (bad) return fail("bScript", { detail: `${bad.line}: ${bad.output[0]}` });
      const r = sim.repo;
      const before = r.currentBranch();
      const lines = [`Merging ${S(o, "source", "feature")} into ${before}`, ""];
      try {
        const m = merge(r, S(o, "source", "feature"), { ff: o.choice("mode", ["ff", "no-ff", "ff-only"] as const, "ff") });
        lines.push(`Outcome: ${m.kind}`, ...m.messages.map((x) => `  ${x}`));
        if (m.conflicts.length)
          lines.push(
            "Conflicted files:",
            ...m.conflicts.map((c) => `  ${c}`),
            "",
            ...m.conflicts.flatMap((c) => [`--- ${c} (working tree) ---`, r.work.get(c) ?? ""]),
          );
        else lines.push("", "History:", ...logLines(r, { oneline: true, graph: true, all: true }));
      } catch (e) {
        if (e instanceof GitError) lines.push(`Refused: ${e.message}`);
        else throw e;
      }
      lines.push(
        "",
        "On a real repository, preview without touching anything: git merge-tree --write-tree <target> <source>   (Git 2.38+)",
      );
      return out(lines.join("\n"), "merge-preview.txt", {});
    },
  }),

  "git-merge-compatibility-checker": mk({
    ...P,
    sensitive: false,
    refs: ["git-merge", "git-diff"],
    kh: "កម្មវិធីពិនិត្យភាពឆបគ្នានៃ Git Merge",
    ov: [
      "Compares the changed-file lists of two branches (git diff --name-status <base>...<branch>) and flags the files both sides touched: modify/modify, modify/delete, add/add, rename conflicts and risky file kinds.",
      "ប្រៀបធៀបបញ្ជីឯកសារដែលបានផ្លាស់ប្តូរនៃ branch ពីរ (git diff --name-status <base>...<branch>) ហើយសម្គាល់ឯកសារដែលភាគីទាំងពីរប៉ះ៖ modify/modify, modify/delete, add/add, rename conflict និងប្រភេទឯកសារមានហានិភ័យ។",
    ],
    limPlus: [
      'File level only: two edits in different parts of one file can still merge cleanly, so "both modified" means likely, not certain, conflict.',
      'កម្រិតឯកសារតែប៉ុណ្ណោះ៖ ការកែពីរផ្នែកផ្សេងគ្នានៃឯកសារតែមួយអាចបញ្ចូលបានស្អាត ដូច្នេះ "both modified" មានន័យថាអាចមានជម្លោះ មិនប្រាកដទេ។',
    ],
    opts: [
      inp(
        "Two sections: === OURS === (git diff --name-status base...ours) and === THEIRS === (the same for the other branch).",
        "ពីរផ្នែក៖ === OURS === (git diff --name-status base...ours) និង === THEIRS === (ដូចគ្នាសម្រាប់ branch ផ្សេង)។",
      ),
    ],
    s: [
      {
        input:
          "=== OURS ===\nM\tsrc/app.js\nM\tpackage-lock.json\nA\tdocs/a.md\nD\told.txt\n=== THEIRS ===\nM\tsrc/app.js\nM\tpackage-lock.json\nM\told.txt\nA\tdocs/a.md\nA\tnew.txt\n",
      },
      { input: "=== OURS ===\nR100\ta.txt\tb.txt\n=== THEIRS ===\nM\ta.txt\nM\tz.txt\n" },
    ],
    run: (_o, text) => {
      const parse = (t: string) =>
        new Map(
          t
            .split(/\r?\n/)
            .map((l) => l.split("\t"))
            .filter((c) => c.length >= 2 && /^[A-Z]/.test(c[0]))
            .map((c) => [c[c.length - 1], c[0][0]] as [string, string])
            .concat(
              t
                .split(/\r?\n/)
                .map((l) => l.split("\t"))
                .filter((c) => c[0]?.startsWith("R") && c.length === 3)
                .map((c) => [c[1], "D"] as [string, string]),
            ),
        );
      const sections: Record<string, string> = {};
      let cur = "";
      for (const l of clean(text).split(/\r?\n/)) {
        const m = /^={3,}\s*(OURS|THEIRS)\s*={3,}$/i.exec(l);
        if (m) cur = m[1].toUpperCase();
        else if (cur) sections[cur] = `${sections[cur] ?? ""}${l}\n`;
      }
      if (!sections.OURS || !sections.THEIRS) fail("bSections", { markers: "=== OURS ===, === THEIRS ===" });
      const a = parse(sections.OURS);
      const b = parse(sections.THEIRS);
      const rows: string[][] = [];
      const kinds: Record<string, string> = {
        MM: "both modified: likely conflict",
        MD: "modified by us, deleted by them: modify/delete conflict",
        DM: "deleted by us, modified by them: modify/delete conflict",
        AA: "added by both: add/add conflict unless identical",
        DD: "deleted by both: clean",
        MA: "inconsistent input",
        AM: "inconsistent input",
      };
      for (const [p, sa] of a) {
        const sb = b.get(p);
        if (!sb) continue;
        const k = kinds[`${sa}${sb}`] ?? `${sa}/${sb}`;
        const lock = /(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|Cargo\.lock|poetry\.lock|go\.sum|composer\.lock)$/.test(p)
          ? "lock file: regenerate it instead of merging by hand"
          : "";
        rows.push([p, sa, sb, k, lock]);
      }
      const risky = rows.filter((r) => !r[3].endsWith("clean"));
      const lines = [
        `Files changed by us: ${a.size}, by them: ${b.size}, by both: ${rows.length}`,
        `Score: ${risky.length === 0 ? "no overlap, a clean merge is very likely" : `${risky.length} file(s) to watch`}`,
        "",
      ];
      if (rows.length) lines.push(table(["File", "Ours", "Theirs", "Assessment", "Note"], rows));
      lines.push("", "Rename detection is not applied here; check git merge-tree --write-tree for the real answer.");
      return out(lines.join("\n"), "compatibility.txt", { overlap: rows.length });
    },
  }),

  "git-merge-strategy-comparison": mk({
    kind: "calc",
    input: false,
    refs: ["git-merge", "git-rebase", "pro-git"],
    kh: "ការប្រៀបធៀបយុទ្ធសាស្ត្របញ្ចូល Git",
    ov: [
      "A comparison table of merge strategies (ort, recursive, resolve, octopus, ours, subtree) and strategy options (-X), with when to use each and the Git version notes.",
      "តារាងប្រៀបធៀបយុទ្ធសាស្ត្របញ្ចូល (ort, recursive, resolve, octopus, ours, subtree) និងជម្រើសយុទ្ធសាស្ត្រ (-X) ជាមួយពេលវេលាប្រើ និងកំណត់ចំណាំជំនាន់ Git។",
    ],
    opts: [se("focus", ["all", "strategies", "options", "histories"], "all", "Which table to show.", "តារាងមួយណាដែលត្រូវបង្ហាញ។")],
    s: [{ focus: "strategies" }, { focus: "histories" }],
    run: (o) => {
      const strat = table(
        ["Strategy", "Branches", "What it does", "Use when", "Git"],
        [
          ["ort", "2", "Three-way merge with rename detection; default", "Almost always", "2.33+ default"],
          ["recursive", "2", "Older default; handles criss-cross bases", "Old Git or compatibility", "all"],
          ["resolve", "2", "Simple three-way, no rename detection", "Rare, very large trees", "all"],
          ["octopus", "2+", "Merges several branches, refuses real conflicts", "Combining independent topics", "all"],
          ["ours", "any", "Keeps our tree, records the merge", "Mark a branch as merged without taking it", "all"],
          ["subtree", "2", "Ort/recursive with the tree shifted", "Importing another project under a directory", "all"],
        ],
      );
      const opt = table(
        ["-X option", "Effect", "Warning"],
        [
          ["ours", "On conflicting hunks take our side", "Silently drops their change"],
          ["theirs", "On conflicting hunks take their side", "Silently drops our change"],
          ["patience / histogram", "Better diff algorithm", "Slower on huge files"],
          ["ignore-space-change / ignore-all-space", "Whitespace does not conflict", "Can hide real reformatting"],
          ["renormalize", "Re-normalises line endings before merging", "Needs consistent .gitattributes"],
          ["find-renames[=n] / no-renames", "Rename detection threshold or off", ""],
          ["subtree[=path]", "Subtree shift", ""],
        ],
      );
      const hist = table(
        ["Style", "Command", "History", "Rewrites commits", "Undo"],
        [
          ["Merge commit", "merge --no-ff", "Branch shape kept", "No", "revert -m 1"],
          ["Fast-forward", "merge --ff-only", "Straight line", "No", "reset (local) / revert"],
          ["Squash", "merge --squash", "One commit per feature", "No (new commit)", "revert <commit>"],
          ["Rebase + ff", "rebase then merge --ff-only", "Straight line", "Yes (branch)", "reflog / ORIG_HEAD"],
        ].map((row) => row.map(gitLabel)),
      );
      const f = S(o, "focus", "all");
      const parts = [
        ...(f === "all" || f === "strategies" ? ["Strategies (-s)", strat, ""] : []),
        ...(f === "all" || f === "options" ? ["Strategy options (-X)", opt, ""] : []),
        ...(f === "all" || f === "histories" ? ["Merge styles", hist, ""] : []),
        "Checked against Git 2.43 documentation (git-scm.com/docs/git-merge, merge-strategies).",
      ];
      return out(parts.join("\n"), "merge-strategies.txt", {});
    },
  }),

  "git-merge-checklist-generator": mk({
    ...G_,
    refs: ["git-merge", "pro-git"],
    kh: "កម្មវិធីបង្កើតបញ្ជីត្រួតពិនិត្យ Git Merge",
    ov: [
      "Generates a Markdown checklist for merging safely: before, during and after, adapted to protected branches, CI, release merges and expected conflicts.",
      "បង្កើតបញ្ជីត្រួតពិនិត្យ Markdown សម្រាប់ការបញ្ចូលដោយសុវត្ថិភាព៖ មុន កំឡុង និងក្រោយ សម្របតាម branch ការពារ CI ការបញ្ចូលចេញផ្សាយ និងជម្លោះដែលរំពឹង។",
    ],
    opts: [
      SRC_(),
      TGT_(),
      bo(
        "protectedBranch",
        true,
        "The target branch is protected (pull request, reviews).",
        "branch គោលដៅត្រូវបានការពារ (pull request, ការពិនិត្យ)។",
      ),
      bo("ci", true, "CI runs on the branch.", "CI រត់លើ branch។"),
      bo("release", false, "This is a release or hotfix merge.", "នេះជាការបញ្ចូលចេញផ្សាយ ឬ hotfix។"),
      bo("conflicts", false, "Conflicts are expected.", "រំពឹងថាមានជម្លោះ។"),
    ],
    s: [{ source: "feature/login" }, { source: "release/1.4", target: "main", release: true, conflicts: true }],
    run: (o) => {
      const s = refOpt(o, "source", "feature/login");
      const t = refOpt(o, "target", "main");
      const c = (x: string) => `- [ ] ${x}`;
      const L = [
        `# Merge checklist: ${s} into ${t}`,
        "",
        "## Before",
        c(`\`git fetch --all --prune\` and update both \`${s}\` and \`${t}\``),
        c("Working tree clean (`git status`)"),
        c(`Review the change: \`git log --oneline ${t}..${s}\` and \`git diff --stat ${t}...${s}\``),
        c(`Preview conflicts: \`git merge-tree --write-tree ${t} ${s}\` (Git 2.38+)`),
        c("No secrets, large files or debug code in the diff"),
      ];
      if (o.bool("ci")) L.push(c(`CI is green on \`${s}\``));
      if (o.bool("protectedBranch"))
        L.push(c("Pull request approved by the required reviewers"), c("Branch is up to date with the target (or merge queue)"));
      if (o.bool("release")) L.push(c("Version, changelog and migration notes updated"), c("Rollback plan written down"));
      L.push("", "## During");
      L.push(c(`\`git switch ${t}\` then merge with the agreed style (merge commit, squash or fast-forward)`));
      if (o.bool("conflicts"))
        L.push(
          c("Resolve every conflict by understanding both sides, not by choosing `ours` blindly"),
          c("`git diff --check` shows no leftover markers"),
          c("Run the tests before committing the merge"),
        );
      L.push("", "## After", c("Run tests and a smoke test on the merged result"));
      if (o.bool("ci")) L.push(c(`CI is green on \`${t}\``));
      L.push(
        c(`Push \`${t}\` (never force-push a shared branch)`),
        c(`Delete the merged branch (\`git branch -d ${s}\`; after a squash use -D once you verified)`),
        c("Tell the team; close the issue or ticket"),
      );
      if (o.bool("release")) L.push(c(`Tag the release (\`git tag -a vX.Y.Z\`) and merge \`${t}\` back into the development branch`));
      return out(L.join("\n"), "merge-checklist.md", {}, "text/markdown");
    },
  }),
};

function SRC_() {
  return tx("source", "feature/login", "Branch (or commit) to merge in.", "branch (ឬ commit) ដែលត្រូវបញ្ចូល។");
}
function TGT_() {
  return tx("target", "main", "Branch that receives the merge.", "branch ដែលទទួលការបញ្ចូល។");
}

export { nu, pad, short, ta, revOpt };
