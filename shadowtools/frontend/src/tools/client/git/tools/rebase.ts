/* Git Tools module rebase (agent B): rebase command generators and todo list tools. Part 1 of 2. */
import { autosquash, parseTodo, TODO_HELP, validateTodo } from "../core/b-sim-rebase";
import { BASE_OPT, BRANCH_OPT, CONFIRM_PUSH, SHELL_OPT, backupLine, safePush } from "../core/b-hist";
import { bo, G, inp, mk, need, note, nu, out, refOpt, revOpt, S, section, tx, withRelated, type GitTool } from "../core/b-kit";
import { rebaseMore } from "./rebase-more";

const R = ["git-rebase", "pro-git"] as const;
const RI = ["git-rebase", "git-reflog", "pro-git"] as const;
const TODO_IN = inp(
  "Contents of the git-rebase-todo file (pick/reword/edit/squash/fixup/drop/exec lines).",
  "មាតិកាឯកសារ git-rebase-todo (បន្ទាត់ pick/reword/edit/squash/fixup/drop/exec)។",
);
const SAMPLE_TODO = "pick 1a2b3c4 add f1\npick 5d6e7f8 add f2\nfixup 9a8b7c6 fixup! add f1\n";

/** Shared body for the one-purpose generators (squash, fixup, reword, drop, edit, ...): checks, backup, the rebase, the push. */
function plan(
  o: Parameters<Parameters<typeof mk>[0]["run"]>[0],
  title: string,
  branch: string,
  steps: string[],
  todoNote: string[],
  confirm: boolean,
): string {
  return [
    note(o, title),
    section(o, "1. Read-only: see what will be rewritten", [G(o, "status", "--short"), G(o, "log", "--oneline", "--graph", "-12")]),
    section(o, "2. Backup (a branch pointer, free and instant)", [backupLine(o, branch)]),
    section(o, "3. Rewrite", steps),
    ...(todoNote.length ? [section(o, "In the editor that opens", todoNote)] : []),
    section(o, "4. Check the result, then go back if it is wrong", [
      G(o, "log", "--oneline", "--graph", "-12"),
      G(o, "range-diff", `${branch}@{1}...${branch}`),
      note(o, `undo: git reset --hard ${branch}@{1}   (or ORIG_HEAD right after the rebase)`),
    ]),
    safePush(o, branch, confirm),
  ].join("\n");
}

const nOpt = nu("count", 3, 1, 200, "How many of the latest commits to rewrite (HEAD~N).", "ចំនួន commit ចុងក្រោយដែលត្រូវសរសេរឡើងវិញ (HEAD~N)។");

export const rebaseTools: Record<string, GitTool> = withRelated({
  "git-rebase-command-builder": mk({
    kind: "gen",
    refs: RI,
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Git Rebase",
    ov: [
      "Builds a git rebase command (plain, interactive, --onto, autosquash, --rebase-merges) with read-only checks, a backup branch and the safe force push.",
      "បង្កើតពាក្យបញ្ជា git rebase (ធម្មតា អន្តរកម្ម --onto autosquash --rebase-merges) ជាមួយការពិនិត្យអានតែប៉ុណ្ណោះ branch បម្រុង និង force push សុវត្ថិភាព។",
    ],
    limPlus: [
      "Text only: nothing is run. Never rebase commits that other people already pulled.",
      "អត្ថបទប៉ុណ្ណោះ គ្មានអ្វីត្រូវបានរត់ទេ។ កុំ rebase commit ដែលអ្នកដទៃបាន pull រួចហើយ។",
    ],
    opts: [
      BASE_OPT,
      BRANCH_OPT,
      bo("interactive", false, "Interactive mode (-i): edit the todo list.", "របៀបអន្តរកម្ម (-i)៖ កែបញ្ជី todo។"),
      bo(
        "autosquash",
        false,
        "Move fixup!/squash! commits next to their targets (needs -i).",
        "ផ្លាស់ទី commit fixup!/squash! ទៅជិតគោលដៅរបស់វា (ត្រូវការ -i)។",
      ),
      bo("rebaseMerges", false, "Keep merge commits (--rebase-merges).", "រក្សា merge commit (--rebase-merges)។"),
      bo(
        "updateRefs",
        false,
        "Also move other branches that point into the rebased range (--update-refs).",
        "ផ្លាស់ទី branch ផ្សេងដែលចង្អុលចូលជួរ rebase ផងដែរ (--update-refs)។",
      ),
      CONFIRM_PUSH,
      SHELL_OPT,
    ],
    s: [
      { base: "main", branch: "feature/login" },
      { base: "origin/main", branch: "feature/login", interactive: true, autosquash: true, confirm: true },
    ],
    run: (o) => {
      const base = revOpt(o, "base", "main");
      const br = refOpt(o, "branch", "feature/login");
      const args = ["rebase"];
      const interactive = o.bool("interactive");
      if (interactive) args.push("-i");
      if (o.bool("autosquash")) args.push(interactive ? "--autosquash" : "--autosquash");
      if (o.bool("rebaseMerges")) args.push("--rebase-merges");
      if (o.bool("updateRefs")) args.push("--update-refs");
      args.push(base);
      const warn =
        o.bool("autosquash") && !interactive
          ? [
              "NOTE: --autosquash only acts in interactive mode unless rebase.autoSquash is set; add -i (the todo can be accepted unchanged).",
            ]
          : [];
      const text = plan(
        o,
        `Rebase ${br} onto ${base}`,
        br,
        [G(o, "switch", br), G(o, ...args), note(o, "if it stops: fix files, git add <file>, git rebase --continue | --skip | --abort")],
        [],
        o.bool("confirm"),
      );
      return out([...warn, text].join("\n"), "rebase.sh", {});
    },
  }),

  "git-interactive-rebase-generator": mk({
    kind: "gen",
    refs: RI,
    kh: "កម្មវិធីបង្កើត Git Interactive Rebase",
    ov: [
      "Generates an interactive rebase for the last N commits or from a given commit, with the todo cheat sheet and a todo you can use with GIT_SEQUENCE_EDITOR for a non-interactive run.",
      "បង្កើត interactive rebase សម្រាប់ N commit ចុងក្រោយ ឬចាប់ពី commit ដែលបានផ្តល់ ជាមួយក្រដាសជំនួយ todo និង todo ដែលអាចប្រើជាមួយ GIT_SEQUENCE_EDITOR ដើម្បីរត់មិនអន្តរកម្ម។",
    ],
    opts: [
      nOpt,
      tx(
        "from",
        "",
        "Start from this commit instead of HEAD~N (the commit itself is NOT rewritten; use <commit>^ to include it).",
        "ចាប់ពី commit នេះជំនួស HEAD~N (commit ខ្លួនវាមិនត្រូវបានសរសេរឡើងវិញទេ ប្រើ <commit>^ ដើម្បីរួមបញ្ចូល)។",
      ),
      BRANCH_OPT,
      CONFIRM_PUSH,
      SHELL_OPT,
    ],
    s: [{ count: 4 }, { from: "a1b2c3d", branch: "bugfix/cart", confirm: true }],
    run: (o) => {
      const br = refOpt(o, "branch", "feature/login");
      const from = S(o, "from", "") ? revOpt(o, "from", "") : `HEAD~${o.int("count", 3, 1, 200)}`;
      const help = TODO_HELP.trim()
        .split("\n")
        .map((l) => `# ${l.replace(/^# ?/, "")}`);
      const text = plan(
        o,
        `Interactive rebase of ${br} from ${from}`,
        br,
        [G(o, "switch", br), G(o, "rebase", "-i", from)],
        [
          "Change the first word of a line, reorder lines, delete a line to drop it (git warns, config rebase.missingCommitsCheck=error makes that fatal).",
        ],
        o.bool("confirm"),
      );
      return out([text, "", note(o, "Cheat sheet"), ...help].join("\n"), "interactive-rebase.sh", {});
    },
  }),

  "git-rebase-todo-editor": mk({
    kind: "parse",
    input: true,
    sensitive: true,
    refs: R,
    kh: "កម្មវិធីកែ Git Rebase Todo",
    ov: [
      "Edits a rebase todo list for you: change commands by line number (2=squash), reorder lines, drop lines or apply autosquash, then validates the result.",
      "កែបញ្ជី rebase todo ឱ្យអ្នក៖ ប្តូរពាក្យបញ្ជាតាមលេខបន្ទាត់ (2=squash) តម្រៀបឡើងវិញ លុបបន្ទាត់ ឬអនុវត្ត autosquash ហើយផ្ទៀងផ្ទាត់លទ្ធផល។",
    ],
    opts: [
      TODO_IN,
      tx(
        "set",
        "",
        "Commands by step number: 2=squash,3=fixup,4=reword,5=drop (steps count from 1, comments excluded).",
        "ពាក្យបញ្ជាតាមលេខជំហាន៖ 2=squash,3=fixup,4=reword,5=drop (រាប់ពី 1 មិនរាប់មតិ)។",
      ),
      tx(
        "order",
        "",
        "New order of the steps, for example 3,1,2. Steps you omit are kept at the end.",
        "លំដាប់ថ្មីនៃជំហាន ឧទាហរណ៍ 3,1,2។ ជំហានដែលលុបចោលនឹងនៅចុងបញ្ចប់។",
      ),
      bo(
        "autosquash",
        false,
        "Apply autosquash: move fixup!/squash! lines under their target.",
        "អនុវត្ត autosquash៖ ផ្លាស់ទីបន្ទាត់ fixup!/squash! ក្រោមគោលដៅ។",
      ),
    ],
    s: [
      { input: SAMPLE_TODO, set: "2=squash" },
      { input: SAMPLE_TODO, autosquash: true },
    ],
    run: (o, text) => {
      const p = parseTodo(need(text));
      if (p.errors.length)
        return out(
          `The todo has errors, nothing was changed:\n${p.errors.map((e) => `  line ${e.line}: ${e.message}`).join("\n")}`,
          "todo.txt",
          { errors: p.errors.length },
        );
      let steps = p.steps.map((s) => ({ ...s }));
      for (const part of S(o, "set", "")
        .split(/[,\s]+/)
        .filter(Boolean)) {
        const m = /^(\d+)=(pick|reword|edit|squash|fixup|drop|p|r|e|s|f|d)$/.exec(part);
        if (!m || Number(m[1]) < 1 || Number(m[1]) > steps.length)
          return out(`Cannot read "${part}": use N=command with N between 1 and ${steps.length}.`, "todo.txt", { errors: 1 });
        const st = steps[Number(m[1]) - 1];
        if (st.op === "exec" || st.op === "break")
          return out(`Step ${m[1]} is ${st.op}; it has no commit to change.`, "todo.txt", { errors: 1 });
        st.op = ({ p: "pick", r: "reword", e: "edit", s: "squash", f: "fixup", d: "drop" } as Record<string, string>)[m[2]] ?? m[2];
      }
      const order = S(o, "order", "")
        .split(/[,\s]+/)
        .filter(Boolean)
        .map(Number);
      if (order.length) {
        if (order.some((n) => !Number.isInteger(n) || n < 1 || n > steps.length) || new Set(order).size !== order.length)
          return out(`The order must list distinct step numbers between 1 and ${steps.length}.`, "todo.txt", { errors: 1 });
        steps = [...order.map((n) => steps[n - 1]), ...steps.filter((_, i) => !order.includes(i + 1))];
      }
      if (o.bool("autosquash")) {
        const commits = steps.filter((s) => s.op !== "exec" && s.op !== "break");
        const sq = autosquash(commits.map((s) => ({ id: s.id, subject: s.rest, op: s.op })));
        const rest = steps.filter((s) => s.op === "exec" || s.op === "break");
        steps = [...sq.map((e) => ({ ...(commits.find((c) => c.id === e.id) as (typeof commits)[number]), op: e.op })), ...rest];
      }
      const lines = steps.map((s) =>
        s.op === "break" ? "break" : s.op === "exec" ? `exec ${s.rest}` : `${s.op} ${s.id}${s.rest ? ` ${s.rest}` : ""}`,
      );
      const errs = validateTodo(parseTodo(lines.join("\n")));
      const msg = errs.length ? ["", "Problems git would report:", ...errs.map((e) => `  line ${e.line}: ${e.message}`)] : [];
      return out([...lines, ...msg].join("\n"), "git-rebase-todo", { steps: steps.length, problems: errs.length });
    },
  }),

  "git-rebase-todo-validator": mk({
    kind: "parse",
    input: true,
    sensitive: true,
    refs: R,
    kh: "កម្មវិធីផ្ទៀងផ្ទាត់ Git Rebase Todo",
    ov: [
      "Validates a rebase todo list the way git does: unknown commands, missing ids, squash or fixup without a previous commit, duplicate commits.",
      "ផ្ទៀងផ្ទាត់បញ្ជី rebase todo ដូច git៖ ពាក្យបញ្ជាមិនស្គាល់ id បាត់ squash ឬ fixup គ្មាន commit មុន commit ស្ទួន។",
    ],
    opts: [TODO_IN],
    s: [{ input: SAMPLE_TODO }, { input: "fixup 1a2b3c4 first\nsquash\nfoo 9a8b7c6 x\npick 1a2b3c4 again\n" }],
    run: (_o, text) => {
      const p = parseTodo(need(text));
      const dup = new Map<string, number>();
      const errs = validateTodo(p);
      for (const s of p.steps)
        if (s.id) {
          if (dup.has(s.id) && !errs.some((e) => e.line === s.line))
            errs.push({ line: s.line, message: `commit ${s.id} is listed twice (line ${dup.get(s.id)})` });
          else dup.set(s.id, s.line);
        }
      errs.sort((a, b) => a.line - b.line);
      const counts = new Map<string, number>();
      for (const s of p.steps) counts.set(s.op, (counts.get(s.op) ?? 0) + 1);
      const lines = [
        errs.length ? `INVALID: ${errs.length} problem(s)` : "VALID: git would accept this todo list.",
        ...errs.map((e) => `  line ${e.line}: ${e.message}`),
        "",
        `Steps: ${p.steps.length} (${[...counts].map(([k, v]) => `${v} ${k}`).join(", ") || "none"}), comment lines: ${p.comments}`,
      ];
      if (p.steps.length && p.steps.every((s) => s.op === "drop"))
        lines.push("Every commit is dropped: git treats an empty todo as 'abort'.");
      return out(lines.join("\n"), "todo-check.txt", { valid: errs.length === 0, problems: errs.length });
    },
  }),

  "git-rebase-squash-generator": mk({
    kind: "gen",
    refs: RI,
    kh: "កម្មវិធីបង្កើត Git Rebase Squash",
    ov: [
      "Squashes the last N commits into one: interactive rebase steps and the non-interactive soft reset alternative, with backup and the safe force push.",
      "បញ្ចូល N commit ចុងក្រោយជាមួយ៖ ជំហាន interactive rebase និងជម្រើស soft reset មិនអន្តរកម្ម ជាមួយការបម្រុង និង force push សុវត្ថិភាព។",
    ],
    opts: [
      nOpt,
      BRANCH_OPT,
      tx(
        "message",
        "Add login feature",
        "Message of the combined commit (soft reset variant).",
        "សារនៃ commit ដែលបានបញ្ចូល (ជម្រើស soft reset)។",
      ),
      CONFIRM_PUSH,
      SHELL_OPT,
    ],
    s: [{ count: 3 }, { count: 5, branch: "feature/cart", message: "Add cart", confirm: true }],
    run: (o) => {
      const n = o.int("count", 3, 1, 200);
      const br = refOpt(o, "branch", "feature/login");
      const msg =
        S(o, "message", "Squashed commits")
          .replace(/[\r\n]+/g, " ")
          .trim() || "Squashed commits";
      const a = plan(
        o,
        `Squash the last ${n} commits of ${br} (interactive)`,
        br,
        [G(o, "switch", br), G(o, "rebase", "-i", `HEAD~${n}`)],
        ["Keep the first line as pick; change pick to squash (keep all messages) or fixup (discard the message) on the others."],
        false,
      );
      const b = [
        note(
          o,
          `Alternative without an editor: soft reset keeps all changes staged (the commits are not on the branch afterwards, ORIG_HEAD and reflog hold them)`,
        ),
        G(o, "reset", "--soft", `HEAD~${n}`),
        G(o, "commit", "-m", msg),
      ].join("\n");
      return out([a.replace(/\n# WARNING[\s\S]*$/, ""), "", b, "", safePush(o, br, o.bool("confirm"))].join("\n"), "squash.sh", {});
    },
  }),

  "git-rebase-fixup-generator": mk({
    kind: "gen",
    refs: RI,
    kh: "កម្មវិធីបង្កើត Git Rebase Fixup",
    ov: [
      "Creates a fixup commit for an earlier commit (git commit --fixup) and folds it in with an autosquash rebase.",
      "បង្កើត fixup commit សម្រាប់ commit មុន (git commit --fixup) ហើយបញ្ចូលវាដោយ autosquash rebase។",
    ],
    opts: [
      tx("target", "a1b2c3d", "The earlier commit the staged change belongs to.", "commit មុនដែលការផ្លាស់ប្តូរដែលបាន stage ជាកម្មសិទ្ធិ។"),
      BRANCH_OPT,
      bo("amendMessage", false, "Use --fixup=amend: also reword the target message.", "ប្រើ --fixup=amend៖ ប្តូរសារគោលដៅផងដែរ។"),
      CONFIRM_PUSH,
      SHELL_OPT,
    ],
    s: [{ target: "a1b2c3d" }, { target: "HEAD~2", branch: "feature/cart", amendMessage: true, confirm: true }],
    run: (o) => {
      const t = revOpt(o, "target", "a1b2c3d");
      const br = refOpt(o, "branch", "feature/login");
      const fix = o.bool("amendMessage") ? `--fixup=amend:${t}` : `--fixup=${t}`;
      return out(
        [
          note(o, `Fold a change into ${t}`),
          G(o, "add", "<files>"),
          G(o, "commit", fix),
          plan(
            o,
            `Squash the fixup into ${t}`,
            br,
            [G(o, "rebase", "-i", "--autosquash", `${t}^`)],
            ["Accept the todo as it is: the fixup! commit is already placed under its target."],
            o.bool("confirm"),
          ),
        ].join("\n"),
        "fixup.sh",
        {},
      );
    },
  }),

  "git-rebase-autosquash-generator": mk({
    kind: "gen",
    refs: RI,
    kh: "កម្មវិធីបង្កើត Git Rebase Autosquash",
    ov: [
      "Explains and generates the autosquash workflow: commit --fixup/--squash, the rebase.autoSquash setting and a non-interactive run with GIT_SEQUENCE_EDITOR=:.",
      "ពន្យល់ និងបង្កើតលំហូរការងារ autosquash៖ commit --fixup/--squash ការកំណត់ rebase.autoSquash និងការរត់មិនអន្តរកម្មជាមួយ GIT_SEQUENCE_EDITOR=:។",
    ],
    opts: [
      BASE_OPT,
      BRANCH_OPT,
      bo("persist", false, "Also show the config that makes autosquash the default.", "បង្ហាញការកំណត់ដែលធ្វើ autosquash ជាលំនាំដើមផងដែរ។"),
      CONFIRM_PUSH,
      SHELL_OPT,
    ],
    s: [{ base: "main" }, { base: "origin/main", persist: true, confirm: true }],
    run: (o) => {
      const base = revOpt(o, "base", "main");
      const br = refOpt(o, "branch", "feature/login");
      const unix = S(o, "shell", "bash") === "bash";
      const noEditor = unix
        ? `GIT_SEQUENCE_EDITOR=: git rebase -i --autosquash ${base}`
        : "# set GIT_SEQUENCE_EDITOR to a no-op command (for example `rem`/`true`) for a non-interactive run";
      return out(
        [
          plan(
            o,
            `Autosquash ${br} onto ${base}`,
            br,
            [G(o, "rebase", "-i", "--autosquash", base), note(o, "without an editor (accepts the todo as sorted):"), noEditor],
            [],
            o.bool("confirm"),
          ),
          ...(o.bool("persist")
            ? [
                "",
                note(o, "Make it the default (only applies to interactive rebases)"),
                G(o, "config", "--global", "rebase.autoSquash", "true"),
              ]
            : []),
        ].join("\n"),
        "autosquash.sh",
        {},
      );
    },
  }),

  "git-rebase-reword-generator": mk({
    kind: "gen",
    refs: RI,
    kh: "កម្មវិធីបង្កើត Git Rebase Reword",
    ov: [
      "Changes the message of an older commit with a reword step (or --amend for the latest commit) and shows the safe push.",
      "ប្តូរសារនៃ commit ចាស់ដោយជំហាន reword (ឬ --amend សម្រាប់ commit ចុងក្រោយ) ហើយបង្ហាញ push សុវត្ថិភាព។",
    ],
    opts: [
      tx("target", "HEAD~2", "The commit whose message to change.", "commit ដែលត្រូវប្តូរសាររបស់វា។"),
      tx(
        "message",
        "",
        "New message for the latest commit only (amend). Empty opens the editor.",
        "សារថ្មីសម្រាប់ commit ចុងក្រោយប៉ុណ្ណោះ (amend)។ ទទេបើកកម្មវិធីកែ។",
      ),
      BRANCH_OPT,
      CONFIRM_PUSH,
      SHELL_OPT,
    ],
    s: [{ target: "HEAD~2" }, { target: "HEAD", message: "Fix typo in login error", confirm: true }],
    run: (o) => {
      const t = revOpt(o, "target", "HEAD~2");
      const br = refOpt(o, "branch", "feature/login");
      const msg = S(o, "message", "")
        .replace(/[\r\n]+/g, " ")
        .trim();
      if (t === "HEAD")
        return out(
          plan(
            o,
            "Reword the latest commit",
            br,
            [msg ? G(o, "commit", "--amend", "-m", msg) : G(o, "commit", "--amend")],
            [],
            o.bool("confirm"),
          ),
          "reword.sh",
          {},
        );
      return out(
        plan(
          o,
          `Reword ${t}`,
          br,
          [G(o, "rebase", "-i", `${t}^`)],
          ["Change `pick` to `reword` (or r) on the line of that commit, save; git then opens the message editor."],
          o.bool("confirm"),
        ),
        "reword.sh",
        {},
      );
    },
  }),

  "git-rebase-drop-generator": mk({
    kind: "gen",
    refs: RI,
    kh: "កម្មវិធីបង្កើត Git Rebase Drop",
    ov: [
      "Removes a commit from history with a drop step, and the alternative revert for shared branches.",
      "លុប commit ចេញពីប្រវត្តិដោយជំហាន drop និងជម្រើស revert សម្រាប់ branch ដែលចែករំលែក។",
    ],
    opts: [
      tx("target", "a1b2c3d", "The commit to remove.", "commit ដែលត្រូវលុប។"),
      BRANCH_OPT,
      bo(
        "shared",
        false,
        "The branch is shared: show revert instead of a rewrite.",
        "branch ត្រូវបានចែករំលែក៖ បង្ហាញ revert ជំនួសការសរសេរឡើងវិញ។",
      ),
      CONFIRM_PUSH,
      SHELL_OPT,
    ],
    s: [{ target: "a1b2c3d" }, { target: "a1b2c3d", shared: true }],
    run: (o) => {
      const t = revOpt(o, "target", "a1b2c3d");
      const br = refOpt(o, "branch", "feature/login");
      if (o.bool("shared"))
        return out(
          [note(o, `${br} is shared: do not rewrite it, add a commit that undoes ${t}`), G(o, "revert", t), G(o, "push")].join("\n"),
          "drop.sh",
          {},
        );
      return out(
        plan(
          o,
          `Drop ${t} from ${br}`,
          br,
          [G(o, "rebase", "-i", `${t}^`)],
          ["Change `pick` to `drop` (or d) on that commit's line, or delete the line. Later commits that depended on it can conflict."],
          o.bool("confirm"),
        ),
        "drop.sh",
        {},
      );
    },
  }),

  "git-rebase-edit-generator": mk({
    kind: "gen",
    refs: RI,
    kh: "កម្មវិធីបង្កើត Git Rebase Edit",
    ov: [
      "Stops at an older commit with an edit step so you can change its content, split it or amend it, then continues.",
      "ឈប់នៅ commit ចាស់ដោយជំហាន edit ដើម្បីអ្នកអាចកែមាតិកា បំបែក ឬ amend វា ហើយបន្ត។",
    ],
    opts: [
      tx("target", "a1b2c3d", "The commit to stop at.", "commit ដែលត្រូវឈប់។"),
      BRANCH_OPT,
      bo("split", false, "Show how to split the commit into two.", "បង្ហាញរបៀបបំបែក commit ជាពីរ។"),
      CONFIRM_PUSH,
      SHELL_OPT,
    ],
    s: [{ target: "a1b2c3d" }, { target: "a1b2c3d", split: true, confirm: true }],
    run: (o) => {
      const t = revOpt(o, "target", "a1b2c3d");
      const br = refOpt(o, "branch", "feature/login");
      const mid = o.bool("split")
        ? [
            G(o, "reset", "HEAD^"),
            note(o, "now stage and commit in pieces (git add -p)"),
            G(o, "add", "-p"),
            G(o, "commit", "-m", "<first part>"),
            G(o, "add", "-A"),
            G(o, "commit", "-m", "<second part>"),
          ]
        : [note(o, "edit the files"), G(o, "add", "<files>"), G(o, "commit", "--amend")];
      return out(
        [
          plan(
            o,
            `Edit ${t}`,
            br,
            [G(o, "rebase", "-i", `${t}^`)],
            ["Change `pick` to `edit` (or e) on that commit's line and save. git stops right after applying it."],
            false,
          ),
          "",
          note(o, "While stopped"),
          ...mid,
          G(o, "rebase", "--continue"),
          "",
          safePush(o, br, o.bool("confirm")),
        ].join("\n"),
        "edit.sh",
        {},
      );
    },
  }),

  "git-rebase-onto-command-generator": mk({
    kind: "gen",
    refs: RI,
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Git Rebase Onto",
    ov: [
      "Generates git rebase --onto <newbase> <oldbase> <branch> to move a range of commits (for example a topic branch that was started from the wrong branch) and shows what moves.",
      "បង្កើត git rebase --onto <newbase> <oldbase> <branch> ដើម្បីផ្លាស់ទីជួរ commit (ឧទាហរណ៍ branch ដែលចាប់ផ្តើមពី branch ខុស) ហើយបង្ហាញអ្វីដែលផ្លាស់ទី។",
    ],
    opts: [
      tx("newbase", "main", "Where the commits should end up (--onto).", "កន្លែងដែល commit ត្រូវទៅដល់ (--onto)។"),
      tx(
        "oldbase",
        "feature/base",
        "The old parent: commits after it (exclusive) are moved.",
        "parent ចាស់៖ commit បន្ទាប់ពីវា (មិនរាប់) ត្រូវផ្លាស់ទី។",
      ),
      BRANCH_OPT,
      CONFIRM_PUSH,
      SHELL_OPT,
    ],
    s: [
      { newbase: "main", oldbase: "feature/base", branch: "feature/topic" },
      { newbase: "release/1.0", oldbase: "a1b2c3d", branch: "hotfix/pay", confirm: true },
    ],
    run: (o) => {
      const nb = revOpt(o, "newbase", "main");
      const ob = revOpt(o, "oldbase", "feature/base");
      const br = refOpt(o, "branch", "feature/topic");
      return out(
        plan(o, `Move the commits ${ob}..${br} onto ${nb}`, br, [G(o, "rebase", "--onto", nb, ob, br)], [], o.bool("confirm")).replace(
          "1. Read-only: see what will be rewritten\n",
          `1. Read-only: these commits will move\n${G(o, "log", "--oneline", `${ob}..${br}`)}\n`,
        ),
        "rebase-onto.sh",
        {},
      );
    },
  }),

  "git-rebase-continue-command-generator": mk({
    kind: "gen",
    refs: R,
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Git Rebase Continue",
    ov: [
      "The commands to continue a stopped rebase after resolving conflicts, with the checks that avoid the common mistakes (unstaged files, leftover markers).",
      "ពាក្យបញ្ជាដើម្បីបន្ត rebase ដែលបានឈប់ក្រោយដោះស្រាយជម្លោះ ជាមួយការពិនិត្យដែលជៀសវាងកំហុសទូទៅ (ឯកសារមិនទាន់ stage សញ្ញាសល់)។",
    ],
    opts: [bo("editor", false, "Skip the message editor (GIT_EDITOR=true).", "រំលងកម្មវិធីកែសារ (GIT_EDITOR=true)។"), SHELL_OPT],
    s: [{}, { editor: true }],
    run: (o) =>
      out(
        [
          note(o, "1. Where are we?"),
          G(o, "status"),
          note(o, "2. No conflict markers may be left"),
          G(o, "diff", "--check"),
          G(o, "grep", "-nE", "^(<<<<<<<|>>>>>>>)"),
          note(o, "3. Stage every resolved file"),
          G(o, "add", "<resolved-files>"),
          note(o, "4. Continue"),
          o.bool("editor") && S(o, "shell", "bash") === "bash" ? "GIT_EDITOR=true git rebase --continue" : G(o, "rebase", "--continue"),
          "",
          note(o, "If this step became empty (the change already exists upstream)"),
          G(o, "rebase", "--skip"),
        ].join("\n"),
        "continue.sh",
        {},
      ),
  }),

  "git-rebase-abort-command-generator": mk({
    kind: "gen",
    refs: R,
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Git Rebase Abort",
    ov: [
      "The commands to give up a rebase and return to the state before it, plus what to do when --abort itself fails.",
      "ពាក្យបញ្ជាដើម្បីបោះបង់ rebase ហើយត្រឡប់ទៅស្ថានភាពមុន ព្រមទាំងអ្វីដែលត្រូវធ្វើពេល --abort ខ្លួនឯងបរាជ័យ។",
    ],
    opts: [BRANCH_OPT, SHELL_OPT],
    s: [{}, { branch: "bugfix/cart" }],
    run: (o) => {
      const br = refOpt(o, "branch", "feature/login");
      return out(
        [
          note(o, "1. Look first (read-only)"),
          G(o, "status"),
          G(o, "reflog", "-8"),
          note(o, "2. Abort: returns the branch to where it was before the rebase started"),
          G(o, "rebase", "--abort"),
          "",
          extra(o, br),
        ].join("\n"),
        "abort.sh",
        {},
      );
    },
  }),

  "git-rebase-skip-command-generator": mk({
    kind: "gen",
    refs: R,
    kh: "កម្មវិធីបង្កើតពាក្យបញ្ជា Git Rebase Skip",
    ov: [
      "When and how to skip a commit during a rebase, with the check that you are not throwing away a change you need.",
      "ពេលណា និងរបៀបរំលង commit កំឡុង rebase ជាមួយការពិនិត្យថាអ្នកមិនបោះបង់ការផ្លាស់ប្តូរដែលត្រូវការ។",
    ],
    opts: [SHELL_OPT],
    s: [{}, { shell: "powershell" }],
    run: (o) =>
      out(
        [
          note(o, "Which commit is being applied right now?"),
          G(o, "status"),
          G(o, "show", "--stat", "REBASE_HEAD"),
          note(o, "Is the same change already upstream? (empty result = yes, skipping is safe)"),
          G(o, "diff", "--stat", "HEAD", "REBASE_HEAD"),
          "",
          note(o, "Skip = this commit is NOT applied and its change is lost from the rewritten branch"),
          G(o, "rebase", "--skip"),
          "",
          note(o, "Changed your mind? the commit is still in the reflog:"),
          G(o, "reflog", "-10"),
        ].join("\n"),
        "skip.sh",
        {},
      ),
  }),

  ...rebaseMore,
});

function extra(o: Parameters<typeof G>[0], br: string): string {
  return [
    note(o, "3. If --abort refuses (rare): the state files belong to git"),
    G(o, "status"),
    note(o, "   .git/rebase-merge or .git/rebase-apply exist while a rebase is open"),
    note(o, `   your original branch tip: ${br}@{1} / ORIG_HEAD`),
  ].join("\n");
}
