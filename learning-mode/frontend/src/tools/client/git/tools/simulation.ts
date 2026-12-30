/* Git Tools module simulation (agent B): command simulators that run only in the in-memory repository. Part 1 of 3 (simulators 1-14). */
import { resolveConflicts, type Choice } from "../core/b-conflict";
import { block, errorsLine, head, realWorld, runAndTranscript, SCENARIO_OPT, SCRIPT_OPT, scriptValue, summaryOf } from "../core/b-sim-kit";
import { graphText, runScenario, snapshot, transcript, type Run } from "../core/b-sim-view";
import { bo, fail, inp, mk, out, S, se, tx, withDefaults, withRelated, type GitTool, type Opts, type Sample } from "../core/b-kit";
import { simulationViz } from "./simulation-viz";

/** Builds a simulator tool: optional script builder from the options, a before/after view and the real-world warnings. */
function sim(cfg: {
  kh: string;
  ov: [string, string];
  refs?: readonly string[];
  scenario: string;
  script: string;
  extra?: ReturnType<typeof tx>[];
  build?: (o: Opts) => string;
  s2: Sample;
  parts?: ("head" | "graph" | "status" | "areas" | "refs" | "stash")[];
  free?: boolean;
}): GitTool {
  return mk({
    kind: "viz",
    refs: [...(cfg.refs ?? ["pro-git"])],
    kh: cfg.kh,
    ov: cfg.ov,
    opts: [SCENARIO_OPT(cfg.scenario), ...(cfg.extra ?? []), ...(cfg.free === false ? [] : [SCRIPT_OPT(cfg.script)])],
    s: [{}, cfg.s2],
    run: (o) => {
      const scenario = S(o, "scenario", cfg.scenario);
      const script = cfg.build ? cfg.build(o) : S(o, "script", cfg.script);
      const { run, text } = runAndTranscript(scenario, script);
      const parts = cfg.parts ?? ["head", "graph", "status"];
      const warn = realWorld(run.user);
      return out(
        [
          head(run, scenario),
          "",
          block("Commands and their output", text),
          "",
          block("Before", summaryOf(run.before, parts).join("\n\n")),
          "",
          block("After", summaryOf({ ...run.before, ...snap(run) }, parts).join("\n\n")),
          ...(warn.length ? ["", block("In a real repository", warn)] : []),
          ...errorsLine(run.user).map((x) => `\n${x}`),
        ].join("\n"),
        "simulation.txt",
        { commands: run.user.length, failed: run.user.filter((r) => !r.ok).length },
      );
    },
  });
}

const snap = (run: Run) => snapshot(run.sim.repo);

const pick = (o: Opts, name: string, def: string): string => scriptValue(o, name, def);

export const simulationTools: Record<string, GitTool> = withRelated(
  withDefaults({
    "git-command-playground": sim({
      kh: "កន្លែងសាកល្បងពាក្យបញ្ជា Git",
      ov: [
        "A safe playground: type git commands (and write/append/delete for files) and see the output, the history graph and the status. Everything happens in a throw-away in-memory repository.",
        "កន្លែងលេងសុវត្ថិភាព៖ វាយពាក្យបញ្ជា git (និង write/append/delete សម្រាប់ឯកសារ) ហើយមើលលទ្ធផល ក្រាហ្វប្រវត្តិ និងស្ថានភាព។ អ្វីៗកើតឡើងក្នុង repository ក្នុងអង្គចងចាំដែលបោះចោលបាន។",
      ],
      scenario: "empty",
      script:
        'git init\nwrite hello.txt hello\ngit add hello.txt\ngit commit -m "First commit"\ngit switch -c feature\nwrite hello.txt hello world\ngit commit -am "Say hello world"\ngit log --oneline',
      s2: {
        scenario: "linear",
        script:
          'git switch -c fix\nwrite app.js console.log(3)\ngit commit -am "Fix"\ngit switch main\ngit merge fix\ngit log --oneline --graph',
      },
    }),
    "git-repository-simulator": sim({
      kh: "កម្មវិធីក្លែងធ្វើ Repository Git",
      ov: [
        "A whole repository in memory: commits, branches, tags, HEAD, index, working tree, stash and reflog. Pick a starting scenario, run your commands and inspect every part of the result.",
        "repository ទាំងមូលក្នុងអង្គចងចាំ៖ commit, branch, tag, HEAD, index, working tree, stash និង reflog។ ជ្រើសសេណារីយ៉ូចាប់ផ្តើម ដំណើរការពាក្យបញ្ជា ហើយពិនិត្យគ្រប់ផ្នែកនៃលទ្ធផល។",
      ],
      scenario: "diverged",
      script: "git merge feature\ngit tag v1.0\ngit reflog",
      s2: { scenario: "dirty", script: "git stash\ngit status\ngit stash pop" },
      parts: ["head", "graph", "status", "areas", "refs", "stash"],
    }),
    "git-commit-simulator": sim({
      kh: "កម្មវិធីក្លែងធ្វើ Commit Git",
      ov: [
        "Shows what git add and git commit do: pick the files and the message, optionally amend, and see how the index, the new commit and the history change.",
        "បង្ហាញអ្វីដែល git add និង git commit ធ្វើ៖ ជ្រើសឯកសារ និងសារ ជ្រើស amend ហើយមើលរបៀប index commit ថ្មី និងប្រវត្តិផ្លាស់ប្តូរ។",
      ],
      scenario: "linear",
      script: "",
      free: false,
      extra: [
        tx("file", "notes.txt", "File to create or change.", "ឯកសារដែលត្រូវបង្កើត ឬកែ។"),
        tx("content", "remember the milk", "New content of that file.", "មាតិកាថ្មីនៃឯកសារនោះ។"),
        tx("message", "Add notes", "Commit message.", "សារ commit។"),
        bo(
          "amend",
          false,
          "Amend the last commit instead of making a new one (rewrites history: the id changes).",
          "កែ commit ចុងក្រោយជំនួសការបង្កើតថ្មី (សរសេរប្រវត្តិឡើងវិញ៖ id ប្តូរ)។",
        ),
      ],
      build: (o) =>
        `write ${pick(o, "file", "notes.txt")} ${pick(o, "content", "remember the milk")}\ngit add ${pick(o, "file", "notes.txt")}\ngit commit ${o.bool("amend") ? "--amend " : ""}-m "${pick(o, "message", "Add notes")}"\ngit show --stat`,
      s2: { amend: true, message: "Add notes (amended)" },
      parts: ["head", "graph", "areas"],
    }),
    "git-branch-simulator": sim({
      kh: "កម្មវិធីក្លែងធ្វើ Branch Git",
      ov: [
        "Creates, switches, renames and deletes branches in a sample repository and shows that a branch is only a movable pointer to a commit.",
        "បង្កើត ប្តូរ ប្តូរឈ្មោះ និងលុប branch ក្នុង repository គំរូ ហើយបង្ហាញថា branch គ្រាន់តែជាសន្ទស្សន៍ចល័តទៅ commit។",
      ],
      scenario: "diverged",
      script: "",
      free: false,
      extra: [
        se("action", ["create", "create-and-commit", "rename", "delete", "list"], "create-and-commit", "What to do.", "អ្វីដែលត្រូវធ្វើ។"),
        tx("name", "topic", "Branch name.", "ឈ្មោះ branch។"),
        tx("to", "topic-renamed", "New name (rename).", "ឈ្មោះថ្មី (rename)។"),
      ],
      build: (o) => {
        const n = pick(o, "name", "topic");
        const a = S(o, "action", "create-and-commit");
        return a === "create"
          ? `git branch ${n}\ngit branch -v`
          : a === "rename"
            ? `git branch ${n}\ngit branch -m ${n} ${pick(o, "to", "topic-renamed")}\ngit branch -v`
            : a === "delete"
              ? `git branch ${n}\ngit branch -d ${n}\ngit branch -v`
              : a === "list"
                ? "git branch -v\ngit branch -a"
                : `git switch -c ${n}\nwrite ${n}.txt work on ${n}\ngit add .\ngit commit -m "Work on ${n}"\ngit branch -v`;
      },
      s2: { action: "rename", name: "old-name", to: "new-name" },
      parts: ["head", "graph", "refs"],
    }),
    "git-merge-simulator": sim({
      kh: "កម្មវិធីក្លែងធ្វើ Merge Git",
      ov: [
        "Merges feature into main in a sample repository with fast-forward, no-ff or squash and shows the resulting history, or the conflict when both sides edited the same line.",
        "merge feature ចូល main ក្នុង repository គំរូដោយ fast-forward, no-ff ឬ squash ហើយបង្ហាញប្រវត្តិលទ្ធផល ឬជម្លោះពេលភាគីទាំងពីរកែបន្ទាត់ដូចគ្នា។",
      ],
      scenario: "diverged",
      script: "",
      free: false,
      extra: [
        se("strategy", ["default", "no-ff", "squash", "ff-only"], "default", "How to merge.", "របៀប merge។"),
        tx("branch", "feature", "Branch to merge into the current one (main).", "branch ដែលត្រូវ merge ចូល branch បច្ចុប្បន្ន (main)។"),
      ],
      build: (o) =>
        `git merge ${S(o, "strategy", "default") === "default" ? "" : `--${S(o, "strategy", "default")} `}${pick(o, "branch", "feature")}\ngit status`,
      s2: { scenario: "conflict", strategy: "no-ff" },
    }),
    "git-rebase-simulator": sim({
      kh: "កម្មវិធីក្លែងធ្វើ Rebase Git",
      ov: [
        "Rebases feature onto main in a sample repository and shows how the commits are copied with new ids, with optional --autosquash and --onto.",
        "rebase feature លើ main ក្នុង repository គំរូ ហើយបង្ហាញរបៀប commit ត្រូវបានចម្លងជាមួយ id ថ្មី ជាមួយ --autosquash និង --onto តាមជម្រើស។",
      ],
      scenario: "rebase",
      script: "",
      free: false,
      extra: [
        tx("upstream", "main", "Upstream branch to rebase onto.", "branch upstream ដែលត្រូវ rebase លើ។"),
        bo("autosquash", false, "--autosquash: fold fixup! commits into their targets.", "--autosquash៖ បត់ commit fixup! ចូលគោលដៅរបស់វា។"),
      ],
      build: (o) => `git rebase ${o.bool("autosquash") ? "--autosquash " : ""}${pick(o, "upstream", "main")}\ngit log --oneline`,
      s2: { autosquash: true },
      parts: ["head", "graph"],
    }),
    "git-reset-simulator": sim({
      kh: "កម្មវិធីក្លែងធ្វើ Reset Git",
      ov: [
        "Runs git reset --soft, --mixed or --hard in a sample repository with uncommitted work and shows exactly what happens to HEAD, the index and the working tree. Safe: it is a simulation.",
        "ដំណើរការ git reset --soft, --mixed ឬ --hard ក្នុង repository គំរូដែលមានការងារមិនទាន់ commit ហើយបង្ហាញអ្វីដែលកើតឡើងចំពោះ HEAD, index និង working tree។ សុវត្ថិភាព៖ វាជាការក្លែងធ្វើ។",
      ],
      scenario: "dirty",
      script: "",
      free: false,
      refs: ["git-reset", "pro-git"],
      extra: [
        se("mode", ["soft", "mixed", "hard"], "mixed", "Reset mode.", "របៀប reset។"),
        tx("target", "HEAD~1", "Where to move the branch.", "កន្លែងផ្លាស់ទី branch។"),
      ],
      build: (o) => `git add app.js\ngit reset --${S(o, "mode", "mixed")} ${scriptValue(o, "target", "HEAD~1")}\ngit status`,
      s2: { mode: "hard", target: "HEAD~2" },
      parts: ["head", "graph", "areas"],
    }),
    "git-revert-simulator": sim({
      kh: "កម្មវិធីក្លែងធ្វើ Revert Git",
      ov: [
        "Reverts a commit in a sample repository: a new commit that undoes it is added and the old one stays in history (safe for shared branches).",
        "revert commit ក្នុង repository គំរូ៖ commit ថ្មីដែលលុបបំបាត់វាត្រូវបានបន្ថែម ហើយ commit ចាស់នៅក្នុងប្រវត្តិ (សុវត្ថិភាពសម្រាប់ branch ដែលចែករំលែក)។",
      ],
      scenario: "linear",
      script: "",
      free: false,
      refs: ["git-revert", "pro-git"],
      extra: [tx("target", "HEAD~1", "Commit to undo.", "commit ដែលត្រូវលុបបំបាត់។")],
      build: (o) => `git revert --no-edit ${scriptValue(o, "target", "HEAD~1")}\ngit log --oneline`,
      s2: { target: "HEAD" },
      parts: ["head", "graph", "areas"],
    }),
    "git-cherry-pick-simulator": sim({
      kh: "កម្មវិធីក្លែងធ្វើ Cherry-pick Git",
      ov: [
        "Copies one commit from another branch onto the current branch in a sample repository and shows the copy with its new id.",
        "ចម្លង commit មួយពី branch ផ្សេងមកលើ branch បច្ចុប្បន្នក្នុង repository គំរូ ហើយបង្ហាញច្បាប់ចម្លងជាមួយ id ថ្មី។",
      ],
      scenario: "diverged",
      script: "",
      free: false,
      refs: ["git-cherry-pick", "pro-git"],
      extra: [
        tx("commit", "feature", "Commit, branch tip or id to copy.", "commit ចុង branch ឬ id ដែលត្រូវចម្លង។"),
        bo("noCommit", false, "-n: apply the change but do not commit.", "-n៖ អនុវត្តការផ្លាស់ប្តូរ តែមិន commit។"),
      ],
      build: (o) => `git cherry-pick ${o.bool("noCommit") ? "-n " : ""}${scriptValue(o, "commit", "feature")}\ngit log --oneline --all`,
      s2: { noCommit: true },
      parts: ["head", "graph", "areas"],
    }),
    "git-stash-simulator": sim({
      kh: "កម្មវិធីក្លែងធ្វើ Stash Git",
      ov: [
        "Shelves uncommitted work, lists the stash and brings it back (apply or pop) in a sample repository, with or without untracked files.",
        "ទុកការងារមិនទាន់ commit ដាក់ឆ្ងាយ រាយ stash ហើយយកវាមកវិញ (apply ឬ pop) ក្នុង repository គំរូ ជាមួយ ឬគ្មានឯកសារ untracked។",
      ],
      scenario: "dirty",
      script: "",
      free: false,
      refs: ["git-stash", "pro-git"],
      extra: [
        se("action", ["push-and-pop", "push-and-list", "push-and-drop", "push-only"], "push-and-pop", "What to do.", "អ្វីដែលត្រូវធ្វើ។"),
        bo("untracked", false, "-u: include untracked files.", "-u៖ រួមបញ្ចូលឯកសារ untracked។"),
        tx("message", "wip", "Stash message.", "សារ stash។"),
      ],
      build: (o) => {
        const a = S(o, "action", "push-and-pop");
        return `git stash push ${o.bool("untracked") ? "-u " : ""}-m "${pick(o, "message", "wip")}"\ngit status\ngit stash list\n${a === "push-and-pop" ? "git stash pop\ngit status" : a === "push-and-drop" ? "git stash drop\ngit stash list" : ""}`;
      },
      s2: { untracked: true, action: "push-and-list" },
      parts: ["areas", "stash"],
    }),
    "git-remote-synchronization-simulator": sim({
      kh: "កម្មវិធីក្លែងធ្វើការធ្វើសមកាលកម្ម Remote Git",
      ov: [
        "Two repositories (origin and your clone): fetch updates the remote-tracking branch only, pull also merges or rebases. See ahead and behind counts before and after.",
        "repository ពីរ (origin និង clone របស់អ្នក)៖ fetch ធ្វើបច្ចុប្បន្នភាព branch តាមដាន remote តែប៉ុណ្ណោះ pull ក៏ merge ឬ rebase ដែរ។ មើលចំនួន ahead និង behind មុន និងក្រោយ។",
      ],
      scenario: "remote",
      script: "",
      free: false,
      refs: ["git-fetch", "git-pull", "pro-git"],
      extra: [se("action", ["fetch", "pull-merge", "pull-rebase", "pull-ff-only"], "fetch", "How to synchronize.", "របៀបធ្វើសមកាលកម្ម។")],
      build: (o) => {
        const a = S(o, "action", "fetch");
        return `git status\n${a === "fetch" ? "git fetch origin" : a === "pull-merge" ? "git pull --no-rebase origin main" : a === "pull-rebase" ? "git pull --rebase origin main" : "git pull --ff-only origin main"}\ngit status\ngit log --oneline --all`;
      },
      s2: { action: "pull-rebase" },
      parts: ["head", "graph"],
    }),
    "git-push-and-pull-simulator": sim({
      kh: "កម្មវិធីក្លែងធ្វើ Push និង Pull Git",
      ov: [
        "Walks through the classic flow: push is rejected when the remote moved, then pull --rebase, then push; or a force push with lease. Shows what each step does to both repositories.",
        "ដើរតាមលំហូរបុរាណ៖ push ត្រូវបានបដិសេធពេល remote ផ្លាស់ប្តូរ បន្ទាប់មក pull --rebase បន្ទាប់មក push ឬ force push ជាមួយ lease។ បង្ហាញអ្វីដែលជំហាននីមួយៗធ្វើចំពោះ repository ទាំងពីរ។",
      ],
      scenario: "remote",
      script: "",
      free: false,
      refs: ["git-push", "git-pull", "pro-git"],
      extra: [
        se(
          "flow",
          ["rejected-then-rebase", "rejected-then-merge", "force-with-lease"],
          "rejected-then-rebase",
          "Which flow to run. force-with-lease overwrites the remote: simulated only.",
          "លំហូរណាមួយត្រូវដំណើរការ។ force-with-lease សរសេរជាន់ remote៖ ក្លែងធ្វើតែប៉ុណ្ណោះ។",
        ),
      ],
      build: (o) => {
        const f = S(o, "flow", "rejected-then-rebase");
        return f === "rejected-then-rebase"
          ? "git push origin main\ngit fetch origin\ngit pull --rebase origin main\ngit push origin main"
          : f === "rejected-then-merge"
            ? "git push origin main\ngit pull --no-rebase origin main\ngit push origin main"
            : "git fetch origin\ngit push --force-with-lease origin main";
      },
      s2: { flow: "force-with-lease" },
      parts: ["head", "graph"],
    }),
    "git-conflict-resolution-simulator": mk({
      kind: "viz",
      refs: ["git-merge", "git-mergetool", "pro-git"],
      kh: "កម្មវិធីក្លែងធ្វើការដោះស្រាយជម្លោះ Git",
      ov: [
        "Merges two branches that edited the same line, shows the conflict markers, resolves them with ours, theirs or both, then adds and commits the merge.",
        "merge branch ពីរដែលកែបន្ទាត់ដូចគ្នា បង្ហាញសញ្ញាជម្លោះ ដោះស្រាយដោយ ours, theirs ឬទាំងពីរ បន្ទាប់មក add និង commit ការ merge។",
      ],
      opts: [
        se("choice", ["ours", "theirs", "both"], "both", "How to resolve every conflict.", "របៀបដោះស្រាយជម្លោះទាំងអស់។"),
        se("scenario", ["conflict"], "conflict", "Scenario (the conflict scenario).", "សេណារីយ៉ូ (សេណារីយ៉ូជម្លោះ)។"),
      ],
      s: [{}, { choice: "theirs" }],
      run: (o) => {
        const run = runScenario("conflict", "git merge feature");
        const sim = run.sim;
        const repo = sim.repo;
        const files = [...repo.conflicts.keys()];
        const marked = files.map((f) => `--- ${f} (with conflict markers) ---\n${repo.work.get(f) ?? ""}`).join("\n");
        const choice = S(o, "choice", "both") as Choice;
        const resolved: string[] = [];
        for (const f of files) {
          const r = resolveConflicts(repo.work.get(f) ?? "", choice);
          repo.writeFile(f, r.text);
          resolved.push(`--- ${f} (resolved: ${choice}) ---\n${r.text}`);
        }
        const finish = sim.runScript('git add .\ngit commit -m "Merge feature (resolved)"\ngit log --oneline --graph');
        return out(
          [
            head(run, "conflict"),
            "",
            block("1. Merge", transcript(run.user)),
            "",
            block("2. Conflicted files", marked || "(none)"),
            "",
            block(`3. Resolved with "${choice}"`, resolved.join("\n") || "(nothing to resolve)"),
            "",
            block("4. Add, commit and result", transcript(finish)),
            "",
            "Tip: ours = the branch you are on (main); theirs = the branch being merged (feature). During a rebase the two are swapped.",
          ].join("\n"),
          "conflict-resolution.txt",
          { files: files.length },
        );
      },
    }),
    "git-interactive-rebase-simulator": mk({
      kind: "viz",
      input: true,
      refs: ["git-rebase", "pro-git"],
      kh: "កម្មវិធីក្លែងធ្វើ Interactive Rebase Git",
      ov: [
        "Edit the todo list (pick, reword, squash, fixup, drop, reorder) of three feature commits and see the rewritten history. Match commits by their subject; use 'reword subject => new message'.",
        "កែបញ្ជី todo (pick, reword, squash, fixup, drop, តម្រៀបឡើងវិញ) នៃ commit feature បីហើយមើលប្រវត្តិដែលសរសេរឡើងវិញ។ ផ្គូផ្គង commit តាមប្រធានបទ ប្រើ 'reword subject => សារថ្មី'។",
      ],
      opts: [
        inp(
          "The todo list, one step per line: op subject. Valid ops: pick reword edit squash fixup drop. (Default: fold the fixup commit and reword add f2.)",
          "បញ្ជី todo មួយជំហានមួយបន្ទាត់៖ op subject។ ops ត្រឹមត្រូវ៖ pick reword edit squash fixup drop។",
        ),
        tx("upstream", "main", "Upstream.", "upstream។"),
      ],
      s: [
        { input: "pick add f1\nfixup fixup! add f1\nreword add f2 => add f2 (reviewed)" },
        { input: "pick add f2\npick add f1\ndrop fixup! add f1", upstream: "main" },
      ],
      run: (o, text) => {
        const todo = (text ?? "").trim() || "pick add f1\nfixup fixup! add f1\nreword add f2 => add f2 (reviewed)";
        if (todo.split("\n").length > 100 || todo.length > 20000) fail("tooManyLines", { max: 100 });
        const run = runScenario(
          "rebase",
          `todo ${todo.replace(/\r?\n/g, "\\n")}\ngit rebase -i ${scriptValue(o, "upstream", "main")}\ngit status\ngit log --oneline`,
        );
        return out(
          [
            head(run, "rebase"),
            "",
            block("Todo list you wrote", todo),
            "",
            block("Before", run.before.graph),
            "",
            block("Commands and their output", transcript(run.user)),
            "",
            block("After", graphText(run.sim.repo)),
            "",
            "Every rewritten commit has a NEW id; the old ones stay in the reflog for a while (see the reflog tools). Only rewrite commits you have not shared, or push with --force-with-lease.",
          ].join("\n"),
          "interactive-rebase.txt",
          {},
        );
      },
    }),
    ...simulationViz,
  }),
);
