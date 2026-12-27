/* Git Tools module simulation (agent B): visualizers built on the in-memory simulator. Part 2 of 2 (visualizers 15-24). */
import { parseGraphLog, mermaidGraph } from "../core/b-graph";
import { block, FORMAT_OPT, graphIn, head, runAndTranscript, SCENARIO_OPT, SCRIPT_OPT, scriptValue, summaryOf } from "../core/b-sim-kit";
import { SAMPLE_GRAPH_LOG } from "../core/b-samples";
import { short, type Repo, type TreeObj } from "../core/b-sim";
import { nodesOf, refRows, runScenario, snapshot, transcript } from "../core/b-sim-view";
import { assess, bo, clean, fail, inp, mk, nu, out, parseCommand, S, se, table, tx, type GitTool } from "../core/b-kit";

function objectLines(repo: Repo, treeId: string, indent: string, out2: string[], depth = 0): void {
  const t = repo.objects.get(treeId) as TreeObj | undefined;
  if (!t || depth > 20) return;
  for (const e of t.entries) {
    out2.push(`${indent}${e.mode === "40000" ? "tree" : "blob"} ${short(e.id)}  ${e.name}${e.mode === "40000" ? "/" : ""}`);
    if (e.mode === "40000") objectLines(repo, e.id, `${indent}  `, out2, depth + 1);
  }
}

const LESSONS: Record<string, { title: string; scenario: string; steps: { say: string; cmd: string }[] }> = {
  "first-commit": {
    title: "Your first commit",
    scenario: "empty",
    steps: [
      { say: "Create a repository.", cmd: "git init" },
      { say: "Create a file in the working tree (a plain write, not a git command).", cmd: "write hello.txt hello" },
      { say: "Stage it: copy the file into the index.", cmd: "git add hello.txt" },
      { say: "Record the staged snapshot as a commit.", cmd: 'git commit -m "First commit"' },
      { say: "Look at the history.", cmd: "git log --oneline" },
    ],
  },
  branching: {
    title: "Branching",
    scenario: "linear",
    steps: [
      { say: "A branch is a pointer: create one and move HEAD to it.", cmd: "git switch -c feature" },
      { say: "Work on the branch.", cmd: "write feature.txt new idea" },
      { say: "Stage and commit.", cmd: "git add ." },
      { say: "Commit on the branch only.", cmd: 'git commit -m "Add feature"' },
      { say: "See both branches.", cmd: "git log --oneline --all" },
      { say: "Go back: main did not move.", cmd: "git switch main" },
    ],
  },
  merging: {
    title: "Merging",
    scenario: "diverged",
    steps: [
      { say: "The two branches have diverged.", cmd: "git log --oneline --all" },
      { say: "Merge feature into main: a merge commit with two parents.", cmd: "git merge feature" },
      { say: "The merged history.", cmd: "git log --oneline" },
    ],
  },
  conflicts: {
    title: "A merge conflict",
    scenario: "conflict",
    steps: [
      { say: "Try to merge: both sides edited the same line.", cmd: "git merge feature" },
      { say: "See which files are in conflict.", cmd: "git status" },
      { say: "Resolve by writing the final content, then stage it.", cmd: "write a.txt final line" },
      { say: "Mark it resolved.", cmd: "git add a.txt" },
      { say: "Finish the merge.", cmd: 'git commit -m "Merge feature"' },
    ],
  },
  undo: {
    title: "Undoing things",
    scenario: "linear",
    steps: [
      { say: "Make a mistake and commit it.", cmd: "write app.js oops" },
      { say: "Commit it.", cmd: 'git commit -am "Oops"' },
      { say: "Undo safely with a new commit (history is kept).", cmd: "git revert --no-edit HEAD" },
      { say: "The history now shows both.", cmd: "git log --oneline" },
    ],
  },
  remote: {
    title: "Working with a remote",
    scenario: "remote",
    steps: [
      { say: "Your clone is one commit ahead, origin has a new commit.", cmd: "git status" },
      { say: "Download without changing your branch.", cmd: "git fetch origin" },
      { say: "Now the divergence is visible.", cmd: "git status" },
      { say: "Replay your work on top.", cmd: "git rebase origin/main" },
      { say: "Publish.", cmd: "git push origin main" },
    ],
  },
  stash: {
    title: "Stashing",
    scenario: "dirty",
    steps: [
      { say: "You have uncommitted work.", cmd: "git status" },
      { say: "Put it on the shelf.", cmd: "git stash" },
      { say: "The tree is clean.", cmd: "git status" },
      { say: "Bring it back.", cmd: "git stash pop" },
    ],
  },
};

function changed(a: string[][], b: string[][]): string[] {
  const A = new Map(a.map((r) => [r[0], r[1]]));
  const B = new Map(b.map((r) => [r[0], r[1]]));
  const L: string[] = [];
  for (const [k, v] of B) if (!A.has(k)) L.push(`+ ${k} created at ${v}`);
  for (const [k, v] of A) if (!B.has(k)) L.push(`- ${k} deleted (was ${v})`);
  for (const [k, v] of B) if (A.has(k) && A.get(k) !== v) L.push(`~ ${k}: ${A.get(k)} -> ${v}`);
  return L;
}

export const simulationViz: Record<string, GitTool> = {
  "git-working-directory-visualizer": mk({
    kind: "viz",
    refs: ["pro-git", "git-status"],
    kh: "កម្មវិធីបង្ហាញ Working Directory Git",
    ov: [
      "Shows the three places a file can live (HEAD, index, working tree) with each file's blob id and state, before and after your commands.",
      "បង្ហាញទីតាំងបីដែលឯកសារអាចនៅ (HEAD, index, working tree) ជាមួយ id blob និងស្ថានភាពនៃឯកសារនីមួយៗ មុន និងក្រោយពាក្យបញ្ជារបស់អ្នក។",
    ],
    opts: [SCENARIO_OPT("dirty"), SCRIPT_OPT("git add app.js\nwrite notes.txt more scratch")],
    s: [{}, { scenario: "linear", script: "write app.js edited\ngit add app.js\nwrite app.js edited again" }],
    run: (o) => {
      const sc = S(o, "scenario", "dirty");
      const { run, text } = runAndTranscript(sc, S(o, "script", ""));
      const b = run.before;
      const a = snapshot(run.sim.repo);
      return out(
        [
          head(run, sc),
          "",
          block("Commands", text),
          "",
          "Where a change lives:",
          "  working tree --(git add)--> index --(git commit)--> HEAD",
          "  working tree <--(git restore)-- index <--(git restore --staged)-- HEAD",
          "",
          block("Before", table(["File", "HEAD", "Index", "Work", "State"], b.areas.length ? b.areas : [["-", "-", "-", "-", "-"]])),
          "",
          block("After", table(["File", "HEAD", "Index", "Work", "State"], a.areas.length ? a.areas : [["-", "-", "-", "-", "-"]])),
          "",
          block("git status", a.status),
        ].join("\n"),
        "working-directory.txt",
        { files: a.areas.length },
      );
    },
  }),

  "git-staging-area-visualizer": mk({
    kind: "viz",
    refs: ["pro-git", "git-add"],
    kh: "កម្មវិធីបង្ហាញ Staging Area Git",
    ov: [
      "Shows the index (staging area) like git ls-files -s and what the next commit would contain, so you see why a file changed after git add is not fully staged.",
      "បង្ហាញ index (staging area) ដូច git ls-files -s និងអ្វីដែល commit បន្ទាប់នឹងមាន ដូច្នេះអ្នកឃើញមូលហេតុដែលឯកសារកែក្រោយ git add មិនត្រូវបាន stage ទាំងស្រុង។",
    ],
    opts: [SCENARIO_OPT("dirty"), SCRIPT_OPT("git add app.js\nwrite app.js changed after add")],
    s: [{}, { scenario: "linear", script: "write new.txt new file\ngit add new.txt" }],
    run: (o) => {
      const sc = S(o, "scenario", "dirty");
      const { run, text } = runAndTranscript(sc, S(o, "script", ""));
      const repo = run.sim.repo;
      const entries = [...repo.index].sort(([x], [y]) => (x < y ? -1 : 1)).map(([p, id]) => `100644 ${id.slice(0, 7)} 0\t${p}`);
      const st = repo.status();
      const next = st.staged.map((c) => `  ${c.status}  ${c.path}`);
      const partial = st.unstaged.filter((c) => st.staged.some((s) => s.path === c.path)).map((c) => c.path);
      return out(
        [
          head(run, sc),
          "",
          block("Commands", text),
          "",
          block("Index (like git ls-files -s, ids shortened)", entries.length ? entries : "(empty)"),
          "",
          block("The next commit will contain", next.length ? next : "(nothing is staged)"),
          ...(partial.length
            ? [
                "",
                `Warning: ${partial.join(", ")} changed again after git add: only the earlier staged version goes into the commit. Run git add again to include the newest edit.`,
              ]
            : []),
          "",
          block("Not staged", st.unstaged.length ? st.unstaged.map((c) => `  ${c.status}  ${c.path}`) : "(none)"),
          "",
          block("Untracked", st.untracked.length ? st.untracked.map((p) => `  ${p}`) : "(none)"),
        ].join("\n"),
        "staging-area.txt",
        { staged: st.staged.length },
      );
    },
  }),

  "git-head-reference-visualizer": mk({
    kind: "viz",
    refs: ["pro-git", "git-switch"],
    kh: "កម្មវិធីបង្ហាញ HEAD និង Reference Git",
    ov: [
      "Shows what HEAD points at (a branch, or a commit when detached), which refs point at the same commit and the HEAD reflog, so detached HEAD stops being a mystery.",
      "បង្ហាញអ្វីដែល HEAD ចង្អុលទៅ (branch ឬ commit ពេល detached) ref ណាចង្អុលទៅ commit ដូចគ្នា និង reflog របស់ HEAD ដូច្នេះ detached HEAD លែងជាអាថ៌កំបាំង។",
    ],
    opts: [SCENARIO_OPT("diverged"), SCRIPT_OPT("git switch --detach HEAD~1\ngit switch main")],
    s: [{}, { script: 'git switch --detach main~1\nwrite x.txt lost?\ngit add .\ngit commit -m "Commit on a detached HEAD"' }],
    run: (o) => {
      const sc = S(o, "scenario", "diverged");
      const { run, text } = runAndTranscript(sc, S(o, "script", ""));
      const repo = run.sim.repo;
      const id = repo.headId();
      const same = id ? [...repo.refs].filter(([k, v]) => k !== "refs/stash" && repo.peel(v) === id).map(([k]) => k) : [];
      const refLog = repo
        .reflog("HEAD")
        .slice(0, 12)
        .map((e, i) => `HEAD@{${i}} ${short(e.new)} ${e.msg}`);
      const detached = !repo.currentBranch() && !!id;
      return out(
        [
          head(run, sc),
          "",
          block("Commands", text),
          "",
          block(
            "HEAD",
            [
              head2(repo),
              detached
                ? "HEAD is DETACHED: new commits belong to no branch. Create one with git switch -c <name> before leaving, or they are only reachable through the reflog."
                : "HEAD is attached to a branch: new commits move that branch.",
            ].join("\n"),
          ),
          "",
          block("Refs at the same commit", same.length ? same : "(none)"),
          "",
          block("References", table(["Ref", "Commit", "Points at"], refRows(repo))),
          "",
          block("HEAD reflog (newest first)", refLog.length ? refLog : "(empty)"),
        ].join("\n"),
        "head-reference.txt",
        { detached },
      );
    },
  }),

  "git-commit-tree-visualizer": mk({
    kind: "viz",
    input: true,
    sensitive: true,
    refs: ["pro-git", "git-log"],
    kh: "កម្មវិធីបង្ហាញ Commit Tree Git",
    ov: [
      'Draws the commit graph as ASCII, Mermaid, Graphviz or SVG. Paste git log --format="%h|%p|%D|%s" output (or leave it empty to use a simulated repository).',
      'គូរក្រាហ្វ commit ជា ASCII, Mermaid, Graphviz ឬ SVG។ បិទភ្ជាប់លទ្ធផល git log --format="%h|%p|%D|%s" (ឬទុកទទេដើម្បីប្រើ repository ក្លែងធ្វើ)។',
    ],
    opts: [
      inp(
        'git log --format="%h|%p|%D|%s" output; leave empty to draw the simulated repository below.',
        'លទ្ធផល git log --format="%h|%p|%D|%s"; ទុកទទេដើម្បីគូរ repository ក្លែងធ្វើខាងក្រោម។',
      ),
      FORMAT_OPT,
      SCENARIO_OPT("diverged"),
    ],
    s: [{ input: SAMPLE_GRAPH_LOG }, { input: "", scenario: "rebase", format: "mermaid" }],
    run: (o, text) => {
      const t = clean(text ?? "").trim();
      const nodes = t ? parseGraphLog(t).nodes : nodesOf(runScenario(S(o, "scenario", "diverged"), "git merge feature").sim.repo);
      if (nodes.length > 400) fail("bTooBig", { max: 400, what: "commits" });
      const g = graphIn(nodes, S(o, "format", "ascii"), "Commit graph");
      return out(g.text, `commit-tree.${g.ext}`, { commits: nodes.length }, g.mime);
    },
  }),

  "git-reference-graph-visualizer": mk({
    kind: "viz",
    refs: ["pro-git", "git-branch"],
    kh: "កម្មវិធីបង្ហាញក្រាហ្វ Reference Git",
    ov: [
      "Shows branches, tags, remote-tracking refs and HEAD as labelled arrows pointing at commits, in text or Mermaid, so you can see that refs are just names for commit ids.",
      "បង្ហាញ branch, tag, ref តាមដាន remote និង HEAD ជាព្រួញមានស្លាកចង្អុលទៅ commit ជាអត្ថបទ ឬ Mermaid ដូច្នេះអ្នកឃើញថា ref គ្រាន់តែជាឈ្មោះសម្រាប់ id commit។",
    ],
    opts: [
      SCENARIO_OPT("remote"),
      SCRIPT_OPT("git tag v1.0\ngit switch -c topic"),
      se("format", ["ascii", "mermaid"], "ascii", "Output format.", "ទម្រង់លទ្ធផល។"),
    ],
    s: [{}, { scenario: "diverged", script: "git tag -a v1 -m release", format: "mermaid" }],
    run: (o) => {
      const sc = S(o, "scenario", "remote");
      const { run, text } = runAndTranscript(sc, S(o, "script", ""));
      const repo = run.sim.repo;
      const rows = refRows(repo);
      const h = repo.currentBranch() ? `refs/heads/${repo.currentBranch()}` : short(repo.headId() ?? "");
      if (S(o, "format", "ascii") === "mermaid") {
        const nodes = nodesOf(repo);
        const base = mermaidGraph(nodes).split("\n");
        const extra = rows.map((r, i) => `  r${i}(["${r[0].replace("refs/", "")}"]) --> c${r[1]}`);
        return out(
          [
            ...base,
            ...extra,
            `  HEAD{{HEAD}} --> ${repo.currentBranch() ? `r${rows.findIndex((r) => r[0] === h)}` : `c${short(repo.headId() ?? "")}`}`,
          ].join("\n"),
          "references.mmd",
          { refs: rows.length },
          "text/plain",
        );
      }
      const byCommit = new Map<string, string[]>();
      for (const r of rows)
        byCommit.set(r[1], [
          ...(byCommit.get(r[1]) ?? []),
          r[0].replace(/^refs\/(heads|tags|remotes)\//, (_m, k: string) => (k === "heads" ? "" : k === "tags" ? "tag: " : "")),
        ]);
      return out(
        [
          head(run, sc),
          "",
          block("Commands", text),
          "",
          block("HEAD", head2(repo)),
          "",
          block(
            "Each ref is a file containing one commit id",
            rows.map((r) => `${r[0].padEnd(28)} -> ${r[1]}  ${r[2]}`),
          ),
          "",
          block(
            "Commits and the names pointing at them",
            nodesOf(repo).map((n) => `${short(n.id)}  ${byCommit.get(short(n.id))?.join(", ") ?? "-"}  ${n.subject}`),
          ),
        ].join("\n"),
        "references.txt",
        { refs: rows.length },
      );
    },
  }),

  "git-object-model-visualizer": mk({
    kind: "viz",
    refs: ["pro-git", "git-docs"],
    kh: "កម្មវិធីបង្ហាញ Object Model Git",
    ov: [
      "Shows the objects behind a commit: the commit, its tree, sub-trees and blobs, and the parent link, with real SHA-1 object ids (the simulator hashes like git).",
      "បង្ហាញវត្ថុនៅពីក្រោយ commit៖ commit, tree, sub-tree និង blob និងតំណមេ ជាមួយ id វត្ថុ SHA-1 ពិត (simulator hash ដូច git)។",
    ],
    opts: [
      SCENARIO_OPT("linear"),
      SCRIPT_OPT('write src/lib.js export {}\ngit add .\ngit commit -m "Add lib"'),
      tx("rev", "HEAD", "Commit to inspect.", "commit ដែលត្រូវពិនិត្យ។"),
    ],
    s: [{}, { scenario: "diverged", script: "", rev: "feature" }],
    run: (o) => {
      const sc = S(o, "scenario", "linear");
      const { run, text } = runAndTranscript(sc, S(o, "script", ""));
      const repo = run.sim.repo;
      const id = repo.peel(repo.resolve(scriptValue(o, "rev", "HEAD")));
      const c = repo.commitObj(id);
      const L: string[] = [];
      objectLines(repo, c.tree, "    ", L);
      const counts = { commit: 0, tree: 0, blob: 0, tag: 0 };
      for (const ob of repo.objects.values()) counts[ob.type] += 1;
      return out(
        [
          head(run, sc),
          "",
          block("Commands", text),
          "",
          block("commit " + c.id, [
            `  tree ${c.tree}`,
            ...c.parents.map((p) => `  parent ${p}`),
            `  author ${c.author.name} <${c.author.email}> ${c.author.time} ${c.author.tz}`,
            `  committer ${c.committer.name} <${c.committer.email}> ${c.committer.time} ${c.committer.tz}`,
            "",
            `  ${c.message.trimEnd()}`,
          ]),
          "",
          block(`tree ${short(c.tree)} (the snapshot)`, L.length ? L : "    (empty tree)"),
          "",
          `Objects in this repository: ${counts.commit} commits, ${counts.tree} trees, ${counts.blob} blobs, ${counts.tag} tags.`,
          "A commit never stores a diff: it points at a whole tree. Identical file contents are stored once (same blob id). Real git gives the same ids for the same content, author and times.",
        ].join("\n"),
        "object-model.txt",
        counts,
      );
    },
  }),

  "git-merge-strategy-visualizer": mk({
    kind: "viz",
    refs: ["git-merge", "git-rebase", "pro-git"],
    kh: "កម្មវិធីបង្ហាញយុទ្ធសាស្ត្រ Merge Git",
    ov: [
      "Runs the same feature branch through merge, merge --no-ff, squash merge and rebase + fast-forward, and draws the four resulting histories side by side in text.",
      "ដំណើរការ branch feature ដូចគ្នាតាម merge, merge --no-ff, squash merge និង rebase + fast-forward ហើយគូរប្រវត្តិទាំងបួនជាអត្ថបទ។",
    ],
    opts: [
      bo(
        "ffPossible",
        false,
        "Make a fast-forward possible (main has no new commits of its own).",
        "ធ្វើឱ្យ fast-forward អាចធ្វើទៅបាន (main គ្មាន commit ថ្មីផ្ទាល់ខ្លួន)។",
      ),
    ],
    s: [{}, { ffPossible: true }],
    run: (o) => {
      const pre = o.bool("ffPossible") ? "git switch main\ngit reset --hard HEAD~1\n" : "";
      const S4: [string, string][] = [
        ["git merge feature", "git merge feature"],
        ["git merge --no-ff feature", "git merge --no-ff feature"],
        ["git merge --squash feature + git commit", 'git merge --squash feature\ngit commit -m "Squashed feature"'],
        [
          "git rebase main (on feature) then git merge --ff-only",
          "git switch feature\ngit rebase main\ngit switch main\ngit merge --ff-only feature",
        ],
      ];
      const parts = S4.map(([title, script]) => {
        const r = runScenario("diverged", `${pre}${script}`);
        const failedLine = r.user.find((x) => !x.ok);
        return block(
          title,
          [r.sim.repo.headId() ? snapshot(r.sim.repo).graph : "", ...(failedLine ? [`(${failedLine.output.join(" ")})`] : [])].filter(
            Boolean,
          ),
        );
      });
      return out(
        [
          "Simulation only. Same starting point, four ways to integrate feature into main.",
          "",
          ...parts.flatMap((p) => [p, ""]),
          "Merge keeps the true history; --no-ff always records a merge commit; squash makes one new commit and loses the branch shape; rebase gives a straight line but rewrites the feature commits (new ids).",
        ].join("\n"),
        "merge-strategies.txt",
        {},
      );
    },
  }),

  "git-repository-history-timeline": mk({
    kind: "viz",
    refs: ["pro-git", "git-log"],
    kh: "ខ្សែពេលវេលាប្រវត្តិ Repository Git",
    ov: [
      "Lists the commits of a simulated repository oldest to newest as a timeline with time, author, merge markers and refs. (Times are simulated, one minute apart.)",
      "រាយ commit របស់ repository ក្លែងធ្វើពីចាស់ទៅថ្មីជាខ្សែពេលវេលា ជាមួយម៉ោង អ្នកនិពន្ធ សញ្ញា merge និង ref។ (ម៉ោងជាការក្លែងធ្វើ ឃ្លាតគ្នាមួយនាទី។)",
    ],
    opts: [
      SCENARIO_OPT("diverged"),
      SCRIPT_OPT("git merge feature\ngit tag v1.0"),
      nu("max", 50, 1, 200, "Maximum commits.", "ចំនួន commit អតិបរមា។"),
    ],
    s: [{}, { scenario: "rebase", script: "git rebase --autosquash main", max: 10 }],
    run: (o) => {
      const sc = S(o, "scenario", "diverged");
      const { run, text } = runAndTranscript(sc, S(o, "script", ""));
      const nodes = nodesOf(run.sim.repo, o.int("max", 50, 1, 200)).reverse();
      const rows = nodes.map((n, i) => [
        String(i + 1),
        (n.date ?? "").replace("T", " ").slice(0, 19),
        short(n.id),
        n.parents.length > 1 ? "merge" : n.parents.length === 0 ? "root" : "",
        n.refs.join(", "),
        (n.subject ?? "").slice(0, 60),
      ]);
      return out(
        [
          head(run, sc),
          "",
          block("Commands", text),
          "",
          block(
            "Timeline (oldest first)",
            rows.length ? table(["#", "Time (simulated, UTC)", "Commit", "Kind", "Refs", "Subject"], rows) : "(no commits)",
          ),
        ].join("\n"),
        "timeline.txt",
        { commits: nodes.length },
      );
    },
  }),

  "git-workflow-interactive-learning-tool": mk({
    kind: "viz",
    refs: ["pro-git", "git-docs"],
    kh: "ឧបករណ៍រៀន Git Workflow បែបអន្តរកម្ម",
    ov: [
      "Step-by-step lessons (first commit, branching, merging, conflicts, undo, remote, stash): raise the step number to run one more command and see what it does to the repository.",
      "មេរៀនជាជំហានៗ (commit ដំបូង, branch, merge, ជម្លោះ, undo, remote, stash)៖ បង្កើនលេខជំហានដើម្បីដំណើរការពាក្យបញ្ជាមួយទៀត ហើយមើលអ្វីដែលវាធ្វើចំពោះ repository។",
    ],
    opts: [
      se("lesson", Object.keys(LESSONS), "first-commit", "Lesson.", "មេរៀន។"),
      nu("step", 2, 1, 10, "How many steps to run (1 = only the first).", "ចំនួនជំហានដែលត្រូវដំណើរការ (1 = ជំហានដំបូងតែប៉ុណ្ណោះ)។"),
    ],
    s: [{}, { lesson: "merging", step: 3 }],
    run: (o) => {
      const key = S(o, "lesson", "first-commit");
      const L = LESSONS[key];
      if (!L) fail("bBadRef", { name: key });
      const n = Math.min(o.int("step", 2, 1, 10), L.steps.length);
      const run = runScenario(
        L.scenario,
        L.steps
          .slice(0, n)
          .map((s) => s.cmd)
          .join("\n"),
      );
      const lines: string[] = [];
      L.steps
        .slice(0, n)
        .forEach((s, i) =>
          lines.push(`Step ${i + 1}: ${s.say}`, `  $ ${s.cmd}`, ...(run.user[i]?.output ?? []).map((x) => `    ${x}`), ""),
        );
      const next = L.steps[n];
      return out(
        [
          `Lesson: ${L.title} (step ${n} of ${L.steps.length})`,
          head(run, L.scenario),
          "",
          ...lines,
          block("Now", summaryOf(snapshot(run.sim.repo), ["head", "graph", "status"]).join("\n\n")),
          "",
          next
            ? `Next (step ${n + 1}): ${next.say}\n  $ ${next.cmd}`
            : "Lesson finished. Try the same commands in the command playground, then in a throw-away folder.",
        ].join("\n"),
        "lesson.txt",
        { step: n, of: L.steps.length },
      );
    },
  }),

  "git-command-impact-preview-tool": mk({
    kind: "viz",
    input: true,
    sensitive: true,
    refs: ["pro-git", "git-docs"],
    kh: "ឧបករណ៍មើលផលប៉ះពាល់ពាក្យបញ្ជា Git ជាមុន",
    ov: [
      "Type one git command: it is dry-run in a simulated repository and you see which refs move, how the index and working tree change, and the danger notes of the shared command analyzer. It never runs git.",
      "វាយពាក្យបញ្ជា git មួយ៖ វាត្រូវបានដំណើរការសាកល្បងក្នុង repository ក្លែងធ្វើ ហើយអ្នកឃើញ ref ណាផ្លាស់ទី index និង working tree ផ្លាស់ប្តូរយ៉ាងដូចម្តេច និងកំណត់ចំណាំគ្រោះថ្នាក់។ វាមិនដំណើរការ git ទេ។",
    ],
    limPlus: [
      "The simulator knows the common commands only, on a small sample repository: the preview shows the kind of effect, not the exact result in your repository.",
      "simulator ស្គាល់តែពាក្យបញ្ជាទូទៅ លើ repository គំរូតូច៖ ការមើលជាមុនបង្ហាញប្រភេទផលប៉ះពាល់ មិនមែនលទ្ធផលពិតប្រាកដក្នុង repository របស់អ្នកទេ។",
    ],
    opts: [
      inp("One git command, for example: git reset --hard HEAD~1", "ពាក្យបញ្ជា git មួយ ឧទាហរណ៍៖ git reset --hard HEAD~1"),
      SCENARIO_OPT("dirty"),
    ],
    s: [{ input: "git reset --hard HEAD~1" }, { input: "git merge feature", scenario: "diverged" }],
    run: (o, text) => {
      const cmd = clean(text ?? "").trim();
      if (!cmd) fail("emptyInput", { name: "command" });
      if (cmd.split("\n").length > 1 || cmd.length > 500) fail("lineTooLong", { max: 500 });
      const sc = S(o, "scenario", "dirty");
      const full = /^git\s/.test(cmd) ? cmd : `git ${cmd}`;
      const run = runScenario(sc, full);
      const after = snapshot(run.sim.repo);
      const findings = assess(parseCommand(full));
      const refChanges = changed(run.before.refs, after.refs);
      const areaChanges = changed(
        run.before.areas.map((r) => [r[0], `${r[1]}/${r[2]}/${r[3]}`]),
        after.areas.map((r) => [r[0], `${r[1]}/${r[2]}/${r[3]}`]),
      );
      return out(
        [
          head(run, sc),
          "",
          block("Command", full),
          "",
          block("Simulator output", transcript(run.user)),
          "",
          block("HEAD", `${run.before.head}\n=> ${after.head}`),
          "",
          block("References that move", refChanges.length ? refChanges : "(none)"),
          "",
          block("Files (HEAD/index/work blob ids)", areaChanges.length ? areaChanges : "(no change)"),
          "",
          block(
            "Danger analysis",
            findings.length ? findings.map((f) => `  ${f.severity.toUpperCase()}: ${f.text}`) : "(nothing risky found)",
          ),
          "",
          "Before a risky command in a real repository: git status, a backup branch (git branch backup-<name>) and, where git offers it, --dry-run.",
        ].join("\n"),
        "impact-preview.txt",
        { findings: findings.length },
      );
    },
  }),
};

function head2(repo: Repo): string {
  const cur = repo.currentBranch();
  const id = repo.headId();
  return cur
    ? `HEAD (a file containing "ref: refs/heads/${cur}") -> ${id ? short(id) : "no commit yet"}`
    : `HEAD (detached, contains the commit id) -> ${id ? short(id) : "nothing"}`;
}
