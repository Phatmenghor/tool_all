import { gitLabel } from "../core/kh-table";
/* Git Tools module rebase (agent B): analyzers, planners, history visualizers, reflog, cherry-pick and bisect. Part 2 of 2. */
import { asciiGraph, dotGraph, mermaidGraph, parseGraphLog, svgGraph, Graph } from "../core/b-graph";
import { BASE_OPT, BRANCH_OPT, CONFIRM_PUSH, SHELL_OPT, backupLine, backupName, safePush } from "../core/b-hist";
import { CONFLICT_MEANING, readOpState, sideNote } from "../core/b-opstate";
import { parseReflog } from "../core/b-reflog";
import { SAMPLE_GRAPH_LOG, SAMPLE_ONELINE, SAMPLE_REBASE_STATUS, SAMPLE_REFLOG } from "../core/b-samples";
import { bo, destructive, G, inp, mk, need, note, nu, out, refOpt, revOpt, S, section, se, table, tx, type GitTool } from "../core/b-kit";

const P = { kind: "parse" as const, input: true, sensitive: true };
const R = ["git-rebase", "pro-git"] as const;
const RL = ["git-reflog", "git-rebase"] as const;

export const rebaseMore: Record<string, GitTool> = {
  "git-rebase-conflict-analyzer": mk({
    ...P,
    refs: ["git-rebase", "git-mergetool"],
    kh: "កម្មវិធីវិភាគជម្លោះ Git Rebase",
    ov: [
      "Reads a pasted git status taken during a stopped rebase (or cherry-pick, merge, revert), lists each conflicted file with what it means, explains ours/theirs, shows progress and the next commands.",
      "អាន git status ដែលបិទភ្ជាប់ក្នុងអំឡុង rebase ដែលឈប់ (ឬ cherry-pick, merge, revert) រាយឯកសារជម្លោះនីមួយៗជាមួយអត្ថន័យ ពន្យល់ ours/theirs បង្ហាញដំណើរការ និងពាក្យបញ្ជាបន្ទាប់។",
    ],
    opts: [inp("Output of git status while the rebase is stopped.", "លទ្ធផលនៃ git status ពេល rebase ឈប់។")],
    s: [
      { input: SAMPLE_REBASE_STATUS },
      {
        input:
          'On branch main\nYou have unmerged paths.\n  (fix conflicts and run "git commit")\n\nUnmerged paths:\n\tboth modified:   README.md\n',
      },
    ],
    run: (_o, text) => {
      const st = readOpState(need(text));
      const L = [`Operation in progress: ${st.operation}${st.interactive ? " (interactive)" : ""}`];
      if (st.branch) L.push(`Branch: ${st.branch}${st.onto ? `  onto ${st.onto}` : ""}`);
      if (st.done || st.next) L.push(`Progress: ${st.done || 0} done, ${st.next || 0} remaining`);
      L.push("", sideNote(st.operation), "");
      if (st.conflicts.length) {
        L.push(
          table(
            ["File", "State", "What to do"],
            st.conflicts.map((e) => [e.path, `${e.x}${e.y}`, gitLabel(CONFLICT_MEANING[`${e.x}${e.y}`] ?? "resolve and git add")]),
          ),
        );
        L.push(
          "",
          "Next",
          "  1. edit each conflicted file (or: git checkout --ours|--theirs -- <file>), remove every <<<<<<< ======= >>>>>>> line",
          "  2. git add <file>   (for deletions: git rm <file>)",
        );
      } else L.push("No unmerged paths found in the pasted text.");
      const cont = {
        rebase: "git rebase --continue   (or --skip / --abort)",
        "cherry-pick": "git cherry-pick --continue   (or --skip / --abort)",
        revert: "git revert --continue   (or --abort)",
        merge: "git commit   (or git merge --abort)",
        am: "git am --continue   (or --skip / --abort)",
        bisect: "git bisect good|bad",
        none: "",
      }[st.operation];
      if (cont) L.push(`  3. ${cont}`);
      if (st.others.length) L.push("", `Other changes in the status (${st.others.length}) are not conflicts and are kept.`);
      return out(L.join("\n"), "rebase-conflicts.txt", { conflicts: st.conflicts.length, operation: st.operation });
    },
  }),

  "git-rebase-recovery-guide-generator": mk({
    kind: "gen",
    refs: RL,
    kh: "កម្មវិធីបង្កើតមគ្គុទ្ទេសក៍ស្តារ Git Rebase",
    ov: [
      "Recovery steps for a rebase that went wrong: stuck in the middle, finished but wrong, lost commits, or already pushed. The destructive reset is shown only after you confirm.",
      "ជំហានស្តារសម្រាប់ rebase ដែលខុស៖ ជាប់ពាក់កណ្តាល ចប់ប៉ុន្តែខុស commit បាត់ ឬ push រួច។ reset ដែលបំផ្លាញត្រូវបានបង្ហាញបន្ទាប់ពីអ្នកបញ្ជាក់ប៉ុណ្ណោះ។",
    ],
    opts: [
      se("situation", ["stuck", "finished-wrong", "lost-commits", "pushed"], "finished-wrong", "What happened.", "អ្វីដែលបានកើតឡើង។"),
      BRANCH_OPT,
      bo(
        "confirm",
        false,
        "I understand: show git reset --hard (discards uncommitted work).",
        "ខ្ញុំយល់ហើយ៖ បង្ហាញ git reset --hard (បោះបង់ការងារដែលមិនទាន់ commit)។",
      ),
      SHELL_OPT,
    ],
    s: [{ situation: "finished-wrong" }, { situation: "pushed", branch: "feature/cart", confirm: true }],
    run: (o) => {
      const br = refOpt(o, "branch", "feature/login");
      const sit = S(o, "situation", "finished-wrong");
      const find = section(o, "Find the state before the rebase (read-only)", [
        G(o, "reflog", "show", br, "-15"),
        note(o, "the entry just before 'rebase (start)' is the old tip; ORIG_HEAD also points at it right after the rebase"),
      ]);
      if (sit === "stuck")
        return out(
          [
            section(o, "Still in the middle of the rebase", [G(o, "status"), G(o, "rebase", "--abort")]),
            note(o, "abort restores the branch exactly as it was before the rebase"),
          ].join("\n"),
          "recover.sh",
          {},
        );
      if (sit === "pushed")
        return out(
          [
            find,
            section(o, "Already pushed: other people may have the old commits", [
              note(o, "Option A, safest for shared branches: put the old tip back as a new commit on top"),
              G(o, "revert", "--no-edit", "<new-first-commit>^..HEAD"),
              note(o, "Option B, only if nobody else uses the branch: restore the old tip and push with lease"),
              backupLine(o, br),
            ]),
            destructive({
              warn: "Moving the branch back and force-pushing rewrites the remote branch again.",
              recover: `backup branch ${backupName(br)}`,
              preview: [G(o, "log", "--oneline", `${br}@{1}..${br}`)],
              backup: [backupLine(o, br)],
              command: [G(o, "reset", "--hard", `${br}@{1}`), G(o, "push", "--force-with-lease", "origin", br)],
              confirm: o.bool("confirm"),
            }),
          ].join("\n"),
          "recover.sh",
          {},
        );
      const back = G(o, "reset", "--hard", sit === "lost-commits" ? "<sha-from-reflog>" : `${br}@{1}`);
      return out(
        [
          find,
          section(
            o,
            sit === "lost-commits" ? "Rescue lost commits without moving the branch" : "Keep the new result and look at the old one",
            [
              G(o, "branch", "rescue/old-tip", sit === "lost-commits" ? "<sha-from-reflog>" : `${br}@{1}`),
              G(o, "range-diff", `${br}@{1}...${br}`),
            ],
          ),
          destructive({
            warn: "reset --hard throws away the rebased result and any uncommitted changes.",
            recover: "the rebased result stays in the reflog",
            preview: [G(o, "status", "--short"), G(o, "log", "--oneline", "-5", `${br}@{1}`)],
            backup: [G(o, "branch", "backup/after-rebase", br)],
            command: [back],
            confirm: o.bool("confirm"),
          }),
        ].join("\n"),
        "recover.sh",
        {},
      );
    },
  }),

  "git-history-rewrite-planner": mk({
    kind: "gen",
    refs: ["git-rebase", "git-filter-repo", "pro-git", "git-reflog"],
    kh: "កម្មវិធីរៀបចំផែនការសរសេរប្រវត្តិ Git ឡើងវិញ",
    ov: [
      "Plans a history rewrite (remove a file or secret from all commits, change author, drop a directory, squash everything) with the right tool, a mirror backup, a dry run and the confirmed force push. A leaked secret must be revoked first.",
      "រៀបចំផែនការសរសេរប្រវត្តិឡើងវិញ (លុបឯកសារ ឬអាថ៌កំបាំងពី commit ទាំងអស់ ប្តូរអ្នកនិពន្ធ លុបថត បញ្ចូលទាំងអស់) ជាមួយឧបករណ៍ត្រឹមត្រូវ ការបម្រុង mirror dry run និង force push ដែលបានបញ្ជាក់។ អាថ៌កំបាំងដែលលេចធ្លាយត្រូវដកហូតមុន។",
    ],
    limPlus: [
      "git filter-repo is a separate tool (not part of git). filter-branch is deprecated and shown only as a last resort. Plans are text; nothing runs.",
      "git filter-repo ជាឧបករណ៍ដាច់ដោយឡែក (មិនមែនជាផ្នែកនៃ git)។ filter-branch ត្រូវបានបដិសេធ ហើយបង្ហាញជាផ្លូវចុងក្រោយ។ ផែនការជាអត្ថបទ គ្មានអ្វីរត់ទេ។",
    ],
    opts: [
      se(
        "goal",
        ["remove-file", "remove-directory", "change-author", "replace-text", "squash-all"],
        "remove-file",
        "What to rewrite.",
        "អ្វីដែលត្រូវសរសេរឡើងវិញ។",
      ),
      tx(
        "path",
        "config/secrets.yml",
        "File or directory path (remove-file, remove-directory).",
        "ផ្លូវឯកសារ ឬថត (remove-file, remove-directory)។",
      ),
      tx("oldEmail", "old@example.com", "Old author e-mail (change-author).", "អ៊ីមែលអ្នកនិពន្ធចាស់ (change-author)។"),
      tx("newName", "New Name", "New author name.", "ឈ្មោះអ្នកនិពន្ធថ្មី។"),
      tx("newEmail", "new@example.com", "New author e-mail.", "អ៊ីមែលអ្នកនិពន្ធថ្មី។"),
      tx("remote", "origin", "Remote name.", "ឈ្មោះ remote។"),
      bo("lastResort", false, "Also show the deprecated git filter-branch variant.", "បង្ហាញជម្រើស git filter-branch ដែលបដិសេធផងដែរ។"),
      bo(
        "confirm",
        false,
        "I understand: show the destructive rewrite and the force push (everyone must re-clone).",
        "ខ្ញុំយល់ហើយ៖ បង្ហាញការសរសេរឡើងវិញដែលបំផ្លាញ និង force push (អ្នកគ្រប់គ្នាត្រូវ clone ឡើងវិញ)។",
      ),
      SHELL_OPT,
    ],
    s: [
      { goal: "remove-file", path: "config/secrets.yml" },
      {
        goal: "change-author",
        oldEmail: "old@example.com",
        newName: "Sok Dara",
        newEmail: "dara@example.com",
        confirm: true,
        lastResort: true,
      },
    ],
    run: (o) => {
      const goal = S(o, "goal", "remove-file");
      const p = S(o, "path", "config/secrets.yml");
      const rem = refOpt(o, "remote", "origin");
      const oe = S(o, "oldEmail", "old@example.com");
      const nn = S(o, "newName", "New Name");
      const ne = S(o, "newEmail", "new@example.com");
      const filt: string[] = [];
      const old: string[] = [];
      if (goal === "remove-file") {
        filt.push(G(o, "filter-repo", "--invert-paths", "--path", p));
        old.push(
          G(
            o,
            "filter-branch",
            "--index-filter",
            `git rm --cached --ignore-unmatch -- '${p}'`,
            "--prune-empty",
            "--tag-name-filter",
            "cat",
            "--",
            "--all",
          ),
        );
      } else if (goal === "remove-directory") {
        filt.push(G(o, "filter-repo", "--invert-paths", "--path", p.endsWith("/") ? p : `${p}/`));
        old.push(G(o, "filter-branch", "--index-filter", `git rm -r --cached --ignore-unmatch -- '${p}'`, "--prune-empty", "--", "--all"));
      } else if (goal === "change-author") {
        filt.push(G(o, "filter-repo", "--mailmap", "mailmap.txt"), note(o, `mailmap.txt contains:  ${nn} <${ne}> <${oe}>`));
        old.push(note(o, "filter-branch needs an env-filter script; prefer filter-repo for this"));
      } else if (goal === "replace-text") {
        filt.push(
          G(o, "filter-repo", "--replace-text", "replacements.txt"),
          note(o, "replacements.txt: one rule per line, e.g.  literal-secret==>***REMOVED***"),
        );
      } else
        filt.push(
          G(o, "checkout", "--orphan", "squashed"),
          G(o, "commit", "-m", "Initial commit"),
          note(o, "this drops all history of the current tree: keep the old branch as a backup"),
        );
      const secretNote =
        goal === "remove-file" || goal === "replace-text"
          ? [
              note(
                o,
                "FIRST revoke / rotate every credential that was ever in the history: rewriting does not un-leak it (forks, clones, caches and CI logs keep copies)",
              ),
            ]
          : [];
      return out(
        [
          ...secretNote,
          section(o, "1. Backup: a full mirror clone (git filter-repo refuses to run on a repository that is not a fresh clone)", [
            G(o, "clone", "--mirror", rem === "origin" ? "<remote-url>" : "<remote-url>", "backup.git"),
            G(o, "clone", "<remote-url>", "work"),
          ]),
          section(o, "2. Read-only: find what will change", [G(o, "log", "--oneline", "--all", "--", p), G(o, "count-objects", "-vH")]),
          destructive({
            warn: "History rewriting changes EVERY commit id after the first changed commit: all clones, forks, open pull requests and tags diverge.",
            recover: "the mirror backup.git; the old objects stay in the remote until its garbage collection",
            preview: [
              note(o, "git filter-repo --analyze writes reports to .git/filter-repo/analysis without changing anything"),
              G(o, "filter-repo", "--analyze"),
            ],
            backup: [G(o, "clone", "--mirror", "<remote-url>", "backup.git")],
            command: [
              ...filt,
              ...(o.bool("lastResort") ? [note(o, "last resort, deprecated by git itself:"), ...old] : []),
              ...(goal === "squash-all"
                ? [G(o, "push", "--force-with-lease", "--all", rem), G(o, "push", "--force-with-lease", "--tags", rem)]
                : [
                    note(
                      o,
                      "filter-repo removes the remote on purpose, so add it again; --force-with-lease has no tracking ref to compare here",
                    ),
                    G(o, "remote", "add", rem, "<remote-url>"),
                    G(o, "push", "--force", "--all", rem),
                    G(o, "push", "--force", "--tags", rem),
                  ]),
            ],
            confirm: o.bool("confirm"),
          }),
          "",
          note(o, "After pushing: ask everyone to re-clone (not pull); contact the host to purge cached views if a secret was exposed"),
        ].join("\n"),
        "rewrite-plan.sh",
        {},
      );
    },
  }),

  "git-history-cleanup-planner": mk({
    ...P,
    refs: R,
    kh: "កម្មវិធីរៀបចំផែនការសម្អាតប្រវត្តិ Git",
    ov: [
      "Reads git log --oneline for your branch and proposes a tidy-up: squash WIP/fixup/typo commits into their targets, flag merge commits and duplicate subjects, and emit a ready rebase todo.",
      "អាន git log --oneline របស់ branch អ្នក ហើយស្នើការសម្អាត៖ បញ្ចូល commit WIP/fixup/typo ទៅគោលដៅ ដាក់ទង់ merge commit និងប្រធានបទស្ទួន ហើយបង្កើត rebase todo ដែលរួចរាល់។",
    ],
    opts: [
      inp("Output of git log --oneline (newest first).", "លទ្ធផលនៃ git log --oneline (ថ្មីបំផុតមុន)។"),
      bo("keepMerges", false, "Do not warn about merge commits.", "កុំព្រមានអំពី merge commit។"),
    ],
    s: [{ input: SAMPLE_ONELINE }, { input: "c3 fixup! add a\nb2 wip\na1 add a\n" }],
    run: (o, text) => {
      const commits = need(text)
        .split(/\r?\n/)
        .map((l) => /^([0-9a-f]{4,40}|\w{1,12})\s+(?:\([^)]*\)\s+)?(.*)$/.exec(l.trim()))
        .filter((m): m is RegExpExecArray => !!m)
        .map((m) => ({ id: m[1], subject: m[2].trim() }))
        .reverse();
      if (!commits.length) return out("No commit lines found. Paste the output of git log --oneline.", "cleanup.txt", { commits: 0 });
      const todo: string[] = [];
      const notes: string[] = [];
      const seen = new Map<string, string>();
      commits.forEach((c, i) => {
        const subj = c.subject;
        let op = "pick";
        if (/^(fixup|squash|amend)! /.test(subj)) op = "fixup";
        else if (/^(wip|tmp|temp|oops|fix typo|typo|fixup|minor|stuff|\.+)$/i.test(subj) || /^wip\b/i.test(subj))
          op = i === 0 ? "pick" : "fixup";
        else if (/^Merge (branch|remote-tracking|pull request)/.test(subj)) {
          op = "drop";
          if (!o.bool("keepMerges"))
            notes.push(
              `${c.id}: merge commit "${subj}" is dropped by a plain rebase (rebase flattens merges; use --rebase-merges to keep them)`,
            );
        }
        if (seen.has(subj.toLowerCase()) && op === "pick") {
          notes.push(`${c.id}: same subject as ${seen.get(subj.toLowerCase())}: duplicate or a repeated change?`);
          op = "pick";
        }
        seen.set(subj.toLowerCase(), c.id);
        todo.push(`${op} ${c.id} ${subj}`);
      });
      const squashed = todo.filter((t) => t.startsWith("fixup")).length;
      return out(
        [
          `Commits: ${commits.length}; proposed: ${squashed} squashed away, ${todo.filter((t) => t.startsWith("drop")).length} dropped`,
          "",
          "Proposed todo (oldest first). Review every line: this is a suggestion, not a verdict.",
          "",
          ...todo,
          "",
          ...(notes.length ? ["Notes", ...notes.map((n) => `  - ${n}`), ""] : []),
          `Run: git rebase -i ${commits[0].id}^   (back up first: git branch backup/before-cleanup)`,
        ].join("\n"),
        "cleanup-plan.txt",
        { commits: commits.length, squashed },
      );
    },
  }),

  "git-commit-history-visualizer": mk({
    ...P,
    sensitive: false,
    refs: ["git-log", "pro-git"],
    kh: "កម្មវិធីបង្ហាញប្រវត្តិ Commit Git",
    ov: [
      "Draws pasted commit history as an ASCII graph with branch and tag labels, plus a short summary (commits, merges, branches, tags, roots).",
      "គូរប្រវត្តិ commit ដែលបានបិទភ្ជាប់ជាក្រាហ្វិក ASCII ជាមួយស្លាក branch និង tag រួមទាំងសេចក្តីសង្ខេប (commit, merge, branch, tag, root)។",
    ],
    opts: [
      inp(
        'git log --format="%h|%p|%D|%s" (best) or git log --oneline --decorate [--graph].',
        'git log --format="%h|%p|%D|%s" (ល្អបំផុត) ឬ git log --oneline --decorate [--graph]។',
      ),
      nu("limit", 50, 1, 500, "Draw at most this many commits.", "គូរច្រើនបំផុតប៉ុណ្ណេះ commit។"),
    ],
    s: [{ input: SAMPLE_GRAPH_LOG }, { input: SAMPLE_ONELINE }],
    run: (o, text) => {
      const g = parseGraphLog(need(text));
      const nodes = g.nodes.slice(0, o.int("limit", 50, 1, 500));
      const merges = nodes.filter((n) => n.parents.length > 1).length;
      const refs = nodes.flatMap((n) => n.refs);
      const L = [
        ...asciiGraph(nodes),
        "",
        `Commits: ${nodes.length}${g.nodes.length > nodes.length ? ` of ${g.nodes.length}` : ""}, merges: ${merges}, roots: ${nodes.filter((n) => n.parents.length === 0).length}`,
        `Branches: ${refs.filter((r) => !r.startsWith("tag: ") && !r.startsWith("HEAD")).length}, tags: ${refs.filter((r) => r.startsWith("tag: ")).length}`,
      ];
      if (g.linearGuess)
        L.push('No parent information was in the input: a straight line was assumed. Use --format="%h|%p|%D|%s" for the real shape.');
      return out(L.join("\n"), "history.txt", { commits: nodes.length });
    },
  }),

  "git-commit-dag-visualizer": mk({
    ...P,
    sensitive: false,
    refs: ["git-log", "git-internals"],
    kh: "កម្មវិធីបង្ហាញ Commit DAG របស់ Git",
    ov: [
      "Turns pasted history into a DAG diagram: Mermaid, Graphviz DOT or a standalone SVG (with a text description for screen readers).",
      "បម្លែងប្រវត្តិដែលបានបិទភ្ជាប់ជាដ្យាក្រាម DAG៖ Mermaid, Graphviz DOT ឬ SVG ឯករាជ្យ (មានការពិពណ៌នាអត្ថបទសម្រាប់កម្មវិធីអានអេក្រង់)។",
    ],
    opts: [
      inp('git log --format="%h|%p|%D|%s" output.', 'លទ្ធផល git log --format="%h|%p|%D|%s"។'),
      se("format", ["mermaid", "dot", "svg", "ascii"], "mermaid", "Output format.", "ទម្រង់លទ្ធផល។"),
      nu("limit", 60, 1, 300, "Draw at most this many commits.", "គូរច្រើនបំផុតប៉ុណ្ណេះ commit។"),
    ],
    s: [
      { input: SAMPLE_GRAPH_LOG, format: "mermaid" },
      { input: SAMPLE_GRAPH_LOG, format: "dot" },
    ],
    run: (o, text) => {
      const nodes = parseGraphLog(need(text)).nodes.slice(0, o.int("limit", 60, 1, 300));
      const f = S(o, "format", "mermaid");
      if (f === "svg") return out(svgGraph(nodes), "history.svg", { commits: nodes.length }, "image/svg+xml");
      if (f === "dot") return out(dotGraph(nodes), "history.dot", { commits: nodes.length });
      if (f === "ascii") return out(asciiGraph(nodes).join("\n"), "history.txt", { commits: nodes.length });
      return out(`\`\`\`mermaid\n${mermaidGraph(nodes)}\n\`\`\``, "history.md", { commits: nodes.length }, "text/markdown");
    },
  }),

  "git-reflog-viewer": mk({
    ...P,
    refs: RL,
    kh: "កម្មវិធីមើល Git Reflog",
    ov: [
      "Shows pasted git reflog as a readable table with what each entry did and which entries moved the branch backwards (reset, rebase, amend).",
      "បង្ហាញ git reflog ដែលបានបិទភ្ជាប់ជាតារាងអានបាន ជាមួយអ្វីដែលធាតុនីមួយៗបានធ្វើ និងធាតុណាដែលផ្លាស់ទី branch ថយក្រោយ (reset, rebase, amend)។",
    ],
    opts: [
      inp("Output of git reflog (or git reflog show <branch>).", "លទ្ធផលនៃ git reflog (ឬ git reflog show <branch>)។"),
      se(
        "kind",
        ["all", "commit", "checkout", "reset", "rebase", "merge", "amend", "pull", "cherry-pick", "rewrites"],
        "all",
        "Show only this kind of entry; rewrites = entries that moved a branch away from earlier work.",
        "បង្ហាញតែប្រភេទធាតុនេះ៖ rewrites = ធាតុដែលផ្លាស់ទី branch ឆ្ងាយពីការងារមុន។",
      ),
    ],
    s: [{ input: SAMPLE_REFLOG }, { input: SAMPLE_REFLOG, kind: "rewrites" }],
    run: (o, text) => {
      const { entries, skipped } = parseReflog(need(text));
      const k = S(o, "kind", "all");
      const shown = entries.filter((e) => k === "all" || (k === "rewrites" ? e.rewrites : e.kind === k));
      const L = [
        table(
          ["Ref", "Id", "Kind", "Detail", "Moves back"],
          shown.map((e) => [`${e.ref}@{${e.index}}`, e.id.slice(0, 7), e.kind, e.detail || e.action, e.rewrites ? "yes" : ""]),
        ),
        "",
        `${shown.length} of ${entries.length} entries shown${skipped ? `, ${skipped} unreadable line(s) skipped` : ""}`,
      ];
      return out(L.join("\n"), "reflog.txt", { entries: entries.length, shown: shown.length });
    },
  }),

  "git-reflog-analyzer": mk({
    ...P,
    refs: RL,
    kh: "កម្មវិធីវិភាគ Git Reflog",
    ov: [
      "Analyses a pasted reflog: activity per kind, the most recent destructive-looking entry, and the commit to go back to (the entry just before it), with the recovery commands.",
      "វិភាគ reflog ដែលបានបិទភ្ជាប់៖ សកម្មភាពតាមប្រភេទ ធាតុដែលមើលទៅបំផ្លាញចុងក្រោយ និង commit ដែលត្រូវត្រឡប់ទៅ (ធាតុមុនវា) ជាមួយពាក្យបញ្ជាស្តារ។",
    ],
    limPlus: [
      "The reflog is local and expires (90 days reachable, 30 unreachable by default); entries from other clones are not here.",
      "reflog គឺនៅលើម៉ាស៊ីន ហើយផុតកំណត់ (90 ថ្ងៃ ដែលអាចចូលដល់ 30 ថ្ងៃ ដែលមិនអាចចូលដល់ តាមលំនាំដើម)។ ធាតុពី clone ផ្សេងមិនមានទេ។",
    ],
    opts: [inp("Output of git reflog.", "លទ្ធផលនៃ git reflog។")],
    s: [{ input: SAMPLE_REFLOG }, { input: "9a8b7c6 HEAD@{0}: commit: one\n1a2b3c4 HEAD@{1}: commit (initial): zero\n" }],
    run: (_o, text) => {
      const { entries } = parseReflog(need(text));
      if (!entries.length)
        return out("No reflog lines were recognised. Paste the output of git reflog.", "reflog-analysis.txt", { entries: 0 });
      const counts = new Map<string, number>();
      for (const e of entries) counts.set(e.kind, (counts.get(e.kind) ?? 0) + 1);
      const L = [
        "Activity",
        table(
          ["Kind", "Count"],
          [...counts].sort((a, b) => b[1] - a[1]),
        ),
      ];
      const idx = entries.findIndex((e) => e.rewrites);
      if (idx >= 0 && entries[idx + 1]) {
        const bad = entries[idx];
        const good = entries[idx + 1];
        L.push(
          "",
          `Most recent history-moving entry: ${bad.ref}@{${bad.index}} ${bad.id.slice(0, 7)} ${bad.action}: ${bad.detail}`,
          `State just before it:             ${good.ref}@{${good.index}} ${good.id.slice(0, 7)} ${good.action}: ${good.detail}`,
          "",
          "To look first (safe):",
          `  git log --oneline ${good.id.slice(0, 7)}`,
          "To keep the old state under a new branch (safe):",
          `  git branch rescue ${good.id.slice(0, 7)}`,
          "To move the current branch back (discards uncommitted work, make a backup branch first):",
          `  git reset --hard ${good.id.slice(0, 7)}`,
        );
      } else L.push("", "No reset, rebase finish or amend entries: nothing looks like a history rewrite.");
      return out(L.join("\n"), "reflog-analysis.txt", { entries: entries.length });
    },
  }),

  "git-lost-commit-recovery-guide": mk({
    kind: "gen",
    refs: ["git-reflog", "git-fsck", "pro-git", "git-cat-file"],
    kh: "មគ្គុទ្ទេសក៍ស្តារ Commit ដែលបាត់",
    ov: [
      "Finds and rescues a commit that seems lost (hard reset, deleted branch, detached HEAD, bad rebase, amend): reflog first, then fsck for unreferenced commits, then a branch to hold it.",
      "រក និងជួយសង្គ្រោះ commit ដែលហាក់ដូចជាបាត់ (hard reset, branch ត្រូវលុប, detached HEAD, rebase ខុស, amend)៖ reflog មុន បន្ទាប់មក fsck សម្រាប់ commit គ្មានឯកសារយោង បន្ទាប់មក branch ដើម្បីរក្សាវា។",
    ],
    opts: [
      se(
        "cause",
        ["hard-reset", "deleted-branch", "detached-head", "bad-rebase", "amend", "unknown"],
        "unknown",
        "How the commit got lost.",
        "របៀបដែល commit បាត់។",
      ),
      tx("hint", "", "Part of the commit message you remember (used to filter).", "ផ្នែកនៃសារ commit ដែលអ្នកចងចាំ (ប្រើសម្រាប់ត្រង)។"),
      SHELL_OPT,
    ],
    s: [{ cause: "hard-reset" }, { cause: "unknown", hint: "invoice" }],
    run: (o) => {
      const cause = S(o, "cause", "unknown");
      const hint = S(o, "hint", "")
        .replace(/[\r\n]+/g, " ")
        .trim();
      const steps = [
        section(o, "1. Reflog: nothing is lost until git gc prunes it (default: 30 to 90 days)", [
          G(o, "reflog", "--date=iso", "-30"),
          ...(hint ? [G(o, "log", "-g", "--all", `--grep=${hint}`, "--oneline")] : []),
          ...(cause === "deleted-branch"
            ? [
                note(o, "deleted branch: its last commit is the line 'checkout: moving from <branch>'"),
                G(o, "reflog", "--all", "|", "grep", "<branch>"),
              ]
            : []),
        ]),
        section(o, "2. Not in the reflog? Search unreferenced commits", [
          G(o, "fsck", "--lost-found", "--no-reflogs"),
          G(o, "show", "<sha>"),
          note(o, "dangling commits are listed as: dangling commit <sha>"),
        ]),
        section(o, "3. Pin what you found to a branch (this makes it safe from gc)", [
          G(o, "branch", "rescued/work", "<sha>"),
          note(o, "or look first without moving anything: git switch --detach <sha>"),
        ]),
        note(
          o,
          cause === "bad-rebase"
            ? "after a rebase, the old tip is <branch>@{1} or ORIG_HEAD"
            : cause === "amend"
              ? "after an amend, the old commit is HEAD@{1}"
              : "never run git gc --prune=now until you have recovered everything",
        ),
      ];
      return out(steps.join("\n"), "recover-commit.sh", {});
    },
  }),

  "git-cherry-pick-range-generator": mk({
    kind: "gen",
    refs: ["git-cherry-pick", "pro-git"],
    kh: "កម្មវិធីបង្កើតជួរ Git Cherry-pick",
    ov: [
      "Generates a cherry-pick for a range or list of commits, including the common off-by-one: A..B excludes A, A^..B includes it. Options: -x, --no-commit, merge parent, abort/continue.",
      "បង្កើត cherry-pick សម្រាប់ជួរ ឬបញ្ជី commit រួមទាំងកំហុសគណនាទូទៅ៖ A..B មិនរាប់ A, A^..B រាប់វា។ ជម្រើស៖ -x, --no-commit, merge parent, abort/continue។",
    ],
    opts: [
      tx("from", "a1b2c3d", "First commit of the range.", "commit ដំបូងនៃជួរ។"),
      tx("to", "e4f5a6b", "Last commit of the range (empty = only the first commit).", "commit ចុងក្រោយនៃជួរ (ទទេ = តែ commit ដំបូង)។"),
      bo("inclusive", true, "Include the first commit (A^..B).", "រួមបញ្ចូល commit ដំបូង (A^..B)។"),
      bo(
        "recordOrigin",
        true,
        "Add 'cherry picked from' to messages (-x); only for public branches.",
        "បន្ថែម 'cherry picked from' ទៅសារ (-x)៖ សម្រាប់ branch សាធារណៈប៉ុណ្ណោះ។",
      ),
      bo("noCommit", false, "Apply the changes without committing (-n).", "អនុវត្តការផ្លាស់ប្តូរដោយមិន commit (-n)។"),
      nu(
        "mainline",
        0,
        0,
        8,
        "Parent number for merge commits (-m); 0 = not a merge.",
        "លេខ parent សម្រាប់ merge commit (-m)៖ 0 = មិនមែន merge។",
      ),
      tx("target", "release/1.0", "Branch that receives the commits.", "branch ដែលទទួល commit។"),
      SHELL_OPT,
    ],
    s: [
      { from: "a1b2c3d", to: "e4f5a6b" },
      { from: "a1b2c3d", inclusive: false, recordOrigin: false, noCommit: true, mainline: 1 },
    ],
    run: (o) => {
      const a = revOpt(o, "from", "a1b2c3d");
      const b = S(o, "to", "") ? revOpt(o, "to", "") : "";
      const tgt = refOpt(o, "target", "release/1.0");
      const args = ["cherry-pick"];
      if (o.bool("recordOrigin")) args.push("-x");
      if (o.bool("noCommit")) args.push("-n");
      const m = o.int("mainline", 0, 0, 8);
      if (m) args.push("-m", String(m));
      args.push(b ? `${a}${o.bool("inclusive", true) ? "^" : ""}..${b}` : a);
      return out(
        [
          section(o, "1. Read-only: which commits will be applied (oldest first)", [
            G(o, "log", "--oneline", "--reverse", b ? `${a}${o.bool("inclusive", true) ? "^" : ""}..${b}` : `-1`, ...(b ? [] : [a])),
          ]),
          section(o, "2. Apply", [G(o, "switch", tgt), G(o, ...args)]),
          section(o, "If it stops on a conflict", [
            G(o, "status"),
            note(o, "fix the files, git add them, then:"),
            G(o, "cherry-pick", "--continue"),
            G(o, "cherry-pick", "--skip"),
            G(o, "cherry-pick", "--abort"),
          ]),
          ...(b && o.bool("inclusive", true)
            ? [note(o, "the range uses A^..B so that A itself is included")]
            : b
              ? [note(o, "NOTE: A..B does not include A")]
              : []),
        ].join("\n"),
        "cherry-pick.sh",
        {},
      );
    },
  }),

  "git-cherry-pick-conflict-analyzer": mk({
    ...P,
    refs: ["git-cherry-pick", "git-mergetool"],
    kh: "កម្មវិធីវិភាគជម្លោះ Git Cherry-pick",
    ov: [
      "Reads the output of a failed cherry-pick (or git status during one) and explains the conflicting files, the empty-commit case and what to run next.",
      "អានលទ្ធផលនៃ cherry-pick ដែលបរាជ័យ (ឬ git status ក្នុងអំឡុងនោះ) ហើយពន្យល់ឯកសារជម្លោះ ករណី commit ទទេ និងអ្វីដែលត្រូវរត់បន្ទាប់។",
    ],
    opts: [inp("Output of the failed git cherry-pick or git status.", "លទ្ធផលនៃ git cherry-pick ដែលបរាជ័យ ឬ git status។")],
    s: [
      {
        input:
          'error: could not apply 9a8b7c6... Add retry\nhint: After resolving the conflicts, mark them with\nhint: "git add/rm <pathspec>", then run\nhint: "git cherry-pick --continue".\nCONFLICT (content): Merge conflict in src/pay.js\nUnmerged paths:\n\tboth modified:   src/pay.js\n',
      },
      {
        input:
          "The previous cherry-pick is now empty, possibly due to conflict resolution.\nIf you wish to commit it anyway, use:\n\n    git commit --allow-empty\n\nOtherwise, please use 'git cherry-pick --skip'\n",
      },
    ],
    run: (_o, text) => {
      const t = need(text);
      const st = readOpState(
        t.includes("cherry-pick") && !/CHERRY_PICK_HEAD|You are currently cherry-picking/.test(t)
          ? `${t}\nYou are currently cherry-picking a commit.`
          : t,
      );
      const L: string[] = [];
      const files = [...t.matchAll(/CONFLICT \(([^)]+)\): (?:Merge conflict in|.*?) ([^\n]+)/g)];
      if (/previous cherry-pick is now empty/.test(t))
        L.push(
          "The commit became empty: its change already exists on this branch.",
          "  git cherry-pick --skip              (drop it, usually what you want)",
          "  git commit --allow-empty            (keep an empty commit)",
        );
      else {
        L.push(
          `Conflicts: ${st.conflicts.length || files.length}`,
          ...st.conflicts.map((e) => `  ${e.x}${e.y} ${e.path}: ${gitLabel(CONFLICT_MEANING[`${e.x}${e.y}`] ?? "")}`),
          ...(!st.conflicts.length ? files.map((f) => `  ${f[1]}: ${f[2]}`) : []),
          "",
          sideNote("cherry-pick"),
          "",
          "Next",
          "  1. edit the files, remove the markers",
          "  2. git add <file>",
          "  3. git cherry-pick --continue    (or --skip / --abort)",
        );
      }
      return out(L.join("\n"), "cherry-pick-analysis.txt", { conflicts: st.conflicts.length || files.length });
    },
  }),

  "git-bisect-workflow-generator": mk({
    kind: "gen",
    refs: ["git-bisect", "pro-git"],
    kh: "កម្មវិធីបង្កើតលំហូរការងារ Git Bisect",
    ov: [
      "Generates a git bisect session: manual (mark good/bad) or automatic with git bisect run <script>, with the exit code rules and how to end the session.",
      "បង្កើតវគ្គ git bisect៖ ដោយដៃ (សម្គាល់ good/bad) ឬស្វ័យប្រវត្តិជាមួយ git bisect run <script> ព្រមទាំងច្បាប់ exit code និងរបៀបបញ្ចប់វគ្គ។",
    ],
    opts: [
      tx("bad", "HEAD", "A commit that has the bug.", "commit ដែលមានកំហុស។"),
      tx("good", "v1.0", "A commit (or tag) that works.", "commit (ឬ tag) ដែលដំណើរការ។"),
      tx(
        "command",
        "npm test",
        "Test command for an automatic run (exit 0 = good, 1-124 = bad, 125 = skip). Empty = manual.",
        "ពាក្យបញ្ជាតេស្តសម្រាប់ការរត់ស្វ័យប្រវត្តិ (exit 0 = good, 1-124 = bad, 125 = skip)។ ទទេ = ដោយដៃ។",
      ),
      tx("path", "", "Only test commits that touched this path (optional).", "សាកល្បងតែ commit ដែលប៉ះផ្លូវនេះ (ជម្រើស)។"),
      SHELL_OPT,
    ],
    s: [
      { bad: "HEAD", good: "v1.0" },
      { bad: "HEAD", good: "a1b2c3d", command: "npm test", path: "src/" },
    ],
    run: (o) => {
      const bad = revOpt(o, "bad", "HEAD");
      const good = revOpt(o, "good", "v1.0");
      const cmd = S(o, "command", "")
        .replace(/[\r\n]+/g, " ")
        .trim();
      const path = S(o, "path", "");
      const start = path ? G(o, "bisect", "start", bad, good, "--", path) : G(o, "bisect", "start", bad, good);
      const body = cmd
        ? [
            note(o, "automatic: git runs the script at each step"),
            `git bisect run ${cmd}`,
            note(o, "exit 0 = good, 1-124 and 126-127 = bad, 125 = cannot test (skip), >127 aborts"),
          ]
        : [note(o, "test the checked-out commit, then tell git:"), G(o, "bisect", "good"), G(o, "bisect", "bad"), G(o, "bisect", "skip")];
      return out(
        [
          section(o, "Needs a clean working tree", [G(o, "status", "--short")]),
          section(o, "1. Start", [start]),
          section(o, "2. Find", body),
          section(o, "3. Read the result and always finish", [
            G(o, "bisect", "log"),
            G(o, "bisect", "reset"),
            note(o, "reset returns you to the branch you started from"),
          ]),
        ].join("\n"),
        "bisect.sh",
        {},
      );
    },
  }),

  "git-bisect-result-analyzer": mk({
    ...P,
    sensitive: false,
    refs: ["git-bisect", "pro-git"],
    kh: "កម្មវិធីវិភាគលទ្ធផល Git Bisect",
    ov: [
      "Reads a git bisect log or the final 'is the first bad commit' output: the culprit commit, marks given, skipped commits and the commands to inspect and end the session.",
      "អាន git bisect log ឬលទ្ធផលចុងក្រោយ 'is the first bad commit'៖ commit មានកំហុស ការសម្គាល់ commit ដែលរំលង និងពាក្យបញ្ជាត្រួតពិនិត្យ និងបញ្ចប់វគ្គ។",
    ],
    opts: [inp("Output of git bisect log, or the final bisect message.", "លទ្ធផលនៃ git bisect log ឬសារ bisect ចុងក្រោយ។")],
    s: [
      {
        input:
          "9f8e7d6c5b4a39281706f5e4d3c2b1a098765432 is the first bad commit\ncommit 9f8e7d6c5b4a39281706f5e4d3c2b1a098765432\nAuthor: Dev <dev@example.com>\nDate:   Mon Jan 12 10:00:00 2026 +0000\n\n    Refactor price rounding\n\n src/price.js | 4 ++--\n 1 file changed, 2 insertions(+), 2 deletions(-)\n",
      },
      {
        input:
          "git bisect start\n# status: waiting for both good and bad commits\n# bad: [a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0] Add search\ngit bisect bad a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0\n# good: [0123456789abcdef0123456789abcdef01234567] Init\ngit bisect good 0123456789abcdef0123456789abcdef01234567\n# skip: [bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb] Broken build\ngit bisect skip bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb\n",
      },
    ],
    run: (_o, text) => {
      const t = need(text);
      const first = /^([0-9a-f]{7,40}) is the first bad commit/m.exec(t);
      const marks = {
        good: (t.match(/^git bisect good\b/gm) ?? []).length,
        bad: (t.match(/^git bisect bad\b/gm) ?? []).length,
        skip: (t.match(/^git bisect skip\b/gm) ?? []).length,
      };
      const L: string[] = [];
      if (first) {
        L.push(`First bad commit: ${first[1]}`);
        const au = /^Author:\s*(.*)$/m.exec(t);
        const sub = /^\n\s{4}(.*)$/m.exec(t);
        if (au) L.push(`Author: ${au[1]}`);
        if (sub) L.push(`Subject: ${sub[1]}`);
        L.push(
          "",
          `Inspect: git show ${first[1].slice(0, 12)}`,
          `Blame the lines: git log -1 --format=%H ${first[1].slice(0, 12)}`,
          `Test a revert: git revert ${first[1].slice(0, 12)}`,
        );
      } else {
        L.push(
          "No final result yet: the session is still narrowing down.",
          `Marks so far: ${marks.good} good, ${marks.bad} bad, ${marks.skip} skipped`,
        );
        if (marks.skip) L.push("Skipped commits widen the range: if many are skipped git may only name a range of suspects.");
        L.push("", "Next: git bisect good | bad | skip (or git bisect run <script>)");
      }
      L.push("", "End the session and return to your branch: git bisect reset");
      return out(L.join("\n"), "bisect-result.txt", { found: !!first, ...marks });
    },
  }),
};

export { BASE_OPT, CONFIRM_PUSH, safePush, destructive, Graph };
